import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongodb";
import { Transaction } from "@/models/transaction";
import { buildListFilter, hydrateTransactions } from "@/lib/transaction-query";
import { buildCsv, buildExportBuffer } from "@/lib/excel";
import type { PeriodFilter } from "@/types";

function amountParam(value: string | null): number | undefined {
  const amount = Number(value);
  return value && Number.isFinite(amount) && amount >= 0 ? amount : undefined;
}

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();
  const { searchParams } = request.nextUrl;
  const format = searchParams.get("format") === "csv" ? "csv" : "xlsx";
  const period = (searchParams.get("period") as PeriodFilter) || "this-month";
  const filter = await buildListFilter(session.user.id, {
    period,
    from: searchParams.get("from") ?? undefined,
    to: searchParams.get("to") ?? undefined,
    keyword: searchParams.get("keyword") ?? undefined,
    walletId: searchParams.get("walletId") ?? undefined,
    categoryIds: (searchParams.get("categoryIds") ?? "")
      .split(",")
      .filter(Boolean),
    minAmount: amountParam(searchParams.get("minAmount")),
    maxAmount: amountParam(searchParams.get("maxAmount")),
  });

  const rows = await Transaction.find(filter).sort({ occurredAt: -1 }).lean();
  const items = await hydrateTransactions(
    session.user.id,
    rows as Record<string, unknown>[],
  );

  if (format === "csv") {
    const csv = buildCsv(items);
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": "attachment; filename=giao-dich.csv",
      },
    });
  }

  const buffer = await buildExportBuffer(items);
  return new NextResponse(Buffer.from(buffer), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": "attachment; filename=giao-dich.xlsx",
    },
  });
}
