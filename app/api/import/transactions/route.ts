import { NextRequest } from "next/server";
import ExcelJS from "exceljs";
import mongoose from "mongoose";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongodb";
import { Wallet } from "@/models/wallet";
import { Category } from "@/models/category";
import { Transaction } from "@/models/transaction";
import { applyBalanceDelta } from "@/lib/balance";
import { parseAmount, parseExcelDate, parseExcelTime, applyExcelTime, parseType } from "@/lib/excel";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return new Response("Unauthorized", { status: 401 });
  }

  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return new Response("Missing file", { status: 400 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: Record<string, unknown>) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(payload)}\n\n`),
        );
      };

      try {
        await connectDB();
        const userId = session.user.id;
        const buffer = Buffer.from(await file.arrayBuffer());
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
        const sheet = workbook.worksheets[0];
        if (!sheet) {
          send({ error: "File không có sheet" });
          controller.close();
          return;
        }

        const rows: ExcelJS.Row[] = [];
        sheet.eachRow((row, index) => {
          if (index === 1) {
            return;
          }
          rows.push(row);
        });

        if (rows.length > 5000) {
          send({
            error: "Tối đa 5000 dòng mỗi lần import",
            total: rows.length,
          });
          controller.close();
          return;
        }

        const wallets = await Wallet.find({ userId, isArchived: false });
        const categories = await Category.find({ userId });
        const walletByName = new Map(
          wallets.map((item) => [item.name.trim().toLowerCase(), item]),
        );
        const categoryByKey = new Map(
          categories.map((item) => [
            `${item.kind}:${item.name.trim().toLowerCase()}`,
            item,
          ]),
        );

        let written = 0;
        const errors: string[] = [];
        const mongoSession = await mongoose.startSession();

        try {
          for (let i = 0; i < rows.length; i += 100) {
            const batch = rows.slice(i, i + 100);
            await mongoSession.withTransaction(async () => {
              for (const row of batch) {
                const line = row.number;
                const type = parseType(row.getCell(3).value);
                const amount = parseAmount(row.getCell(4).value);
                const dateValue = parseExcelDate(row.getCell(1).value);
                const timeValue = parseExcelTime(row.getCell(2).value);
                const occurredAt = dateValue
                  ? applyExcelTime(dateValue, timeValue)
                  : null;
                const note = String(row.getCell(5).value ?? "").trim();
                const categoryName = String(row.getCell(6).value ?? "").trim();
                const walletName = String(row.getCell(7).value ?? "").trim();
                const toWalletName = String(row.getCell(8).value ?? "").trim();

                if (!type || !amount || !occurredAt) {
                  errors.push(`Dòng ${line}: thiếu loại, số tiền hoặc ngày`);
                  continue;
                }

                let wallet = walletByName.get(walletName.toLowerCase());
                if (!wallet && walletName) {
                  const created = await Wallet.create(
                    [
                      {
                        userId,
                        name: walletName,
                        type: "cash",
                        icon: "MdAccountBalanceWallet",
                        color: "#0ea5e9",
                        initialBalance: 0,
                        currentBalance: 0,
                        includeInTotal: true,
                        sortOrder: walletByName.size,
                        isArchived: false,
                      },
                    ],
                    { session: mongoSession },
                  );
                  wallet = created[0];
                  walletByName.set(walletName.toLowerCase(), wallet);
                }

                let toWallet = toWalletName
                  ? walletByName.get(toWalletName.toLowerCase())
                  : undefined;
                if (type === "transfer" && !toWallet && toWalletName) {
                  const created = await Wallet.create(
                    [
                      {
                        userId,
                        name: toWalletName,
                        type: "cash",
                        icon: "MdAccountBalanceWallet",
                        color: "#0ea5e9",
                        initialBalance: 0,
                        currentBalance: 0,
                        includeInTotal: true,
                        sortOrder: walletByName.size,
                        isArchived: false,
                      },
                    ],
                    { session: mongoSession },
                  );
                  toWallet = created[0];
                  walletByName.set(toWalletName.toLowerCase(), toWallet);
                }

                let category = categoryName
                  ? categoryByKey.get(
                      `${type === "transfer" ? "expense" : type}:${categoryName.toLowerCase()}`,
                    )
                  : undefined;
                if (!category && type !== "transfer" && categoryName) {
                  const created = await Category.create(
                    [
                      {
                        userId,
                        name: categoryName,
                        kind: type,
                        icon: "MdCategory",
                        color: "#64748b",
                        parentId: null,
                        sortOrder: categoryByKey.size,
                        isSystem: false,
                      },
                    ],
                    { session: mongoSession },
                  );
                  category = created[0];
                  categoryByKey.set(
                    `${type}:${categoryName.toLowerCase()}`,
                    category,
                  );
                }

                if (type !== "transfer" && (!wallet || !category)) {
                  errors.push(`Dòng ${line}: thiếu ví hoặc danh mục`);
                  continue;
                }
                if (type === "transfer" && (!wallet || !toWallet)) {
                  errors.push(`Dòng ${line}: thiếu ví nguồn hoặc ví đích`);
                  continue;
                }

                await Transaction.create(
                  [
                    {
                      userId: new mongoose.Types.ObjectId(userId),
                      type,
                      amount,
                      walletId: type === "transfer" ? null : wallet?._id,
                      fromWalletId: type === "transfer" ? wallet?._id : null,
                      toWalletId: type === "transfer" ? toWallet?._id : null,
                      categoryId: type === "transfer" ? null : category?._id,
                      occurredAt,
                      note,
                      receiptUrl: null,
                      receiptPublicId: null,
                    },
                  ],
                  { session: mongoSession },
                );
                await applyBalanceDelta(
                  mongoSession,
                  userId,
                  {
                    type,
                    amount,
                    walletId: wallet ? String(wallet._id) : null,
                    fromWalletId: wallet ? String(wallet._id) : null,
                    toWalletId: toWallet ? String(toWallet._id) : null,
                  },
                  1,
                );
                written += 1;
              }
            });

            send({
              percent: Math.round(((i + batch.length) / rows.length) * 100),
              written,
              total: rows.length,
              errors,
            });
          }
        } finally {
          await mongoSession.endSession();
        }

        send({
          percent: 100,
          written,
          total: rows.length,
          errors,
          done: true,
        });
      } catch (error) {
        send({
          error: error instanceof Error ? error.message : "Import thất bại",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
