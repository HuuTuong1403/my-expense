"use server";

import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { fail, ok, requireUserId } from "@/lib/session";
import { serializeDoc } from "@/lib/serialize";
import { applyBalanceDelta, withMongoTransaction } from "@/lib/balance";
import {
  computeMaturityDate,
  daysRemainingUntil,
  expectedInterestAtMaturity,
  settlementInterest,
} from "@/lib/savings";
import {
  closeSavingsAccountSchema,
  createSavingsAccountSchema,
  depositSavingsSchema,
  withdrawSavingsSchema,
} from "@/lib/validations/savings";
import { SavingsAccount } from "@/models/savings-account";
import { Transaction } from "@/models/transaction";
import { Wallet } from "@/models/wallet";
import type { SavingsAccountClient, WalletClient } from "@/types";

function revalidateSavings() {
  revalidatePath("/");
  revalidatePath("/wallets");
  revalidatePath("/transactions");
  revalidatePath("/savings");
}

function toClient(
  account: Record<string, unknown>,
  balance: number,
): SavingsAccountClient {
  const base = serializeDoc<
    Omit<
      SavingsAccountClient,
      "currentBalance" | "expectedInterest" | "daysRemaining"
    >
  >(account);
  const interestRate = Number(base.interestRate);
  const termMonths = Number(base.termMonths);
  return {
    ...base,
    currentBalance: balance,
    expectedInterest: expectedInterestAtMaturity(
      balance,
      interestRate,
      termMonths,
    ),
    daysRemaining: daysRemainingUntil(new Date(base.maturityDate)),
  };
}

async function createTransfer(
  session: mongoose.ClientSession,
  userId: string,
  input: {
    fromWalletId: string;
    toWalletId: string;
    amount: number;
    occurredAt: Date;
    note: string;
  },
) {
  await Transaction.create(
    [
      {
        userId: new mongoose.Types.ObjectId(userId),
        type: "transfer",
        amount: input.amount,
        walletId: null,
        fromWalletId: new mongoose.Types.ObjectId(input.fromWalletId),
        toWalletId: new mongoose.Types.ObjectId(input.toWalletId),
        categoryId: null,
        occurredAt: input.occurredAt,
        note: input.note,
        receiptUrl: null,
        receiptPublicId: null,
      },
    ],
    { session },
  );
  await applyBalanceDelta(
    session,
    userId,
    {
      type: "transfer",
      amount: input.amount,
      fromWalletId: input.fromWalletId,
      toWalletId: input.toWalletId,
    },
    1,
  );
}

export async function listSavingsAccountsAction() {
  const userId = await requireUserId();
  const accounts = await SavingsAccount.find({ userId })
    .sort({ status: 1, maturityDate: 1, createdAt: -1 })
    .lean();

  const walletIds = accounts.map((item) => item.walletId);
  const wallets = await Wallet.find({
    userId,
    _id: { $in: walletIds },
  }).lean();
  const balanceMap = new Map(
    wallets.map((wallet) => [String(wallet._id), wallet.currentBalance]),
  );

  const items = accounts.map((account) =>
    toClient(
      account as unknown as Record<string, unknown>,
      balanceMap.get(String(account.walletId)) ?? 0,
    ),
  );

  // active first
  items.sort((a, b) => {
    if (a.status === b.status) {
      return (
        new Date(a.maturityDate).getTime() - new Date(b.maturityDate).getTime()
      );
    }
    return a.status === "active" ? -1 : 1;
  });

  const totalPrincipal = items
    .filter((item) => item.status === "active")
    .reduce((sum, item) => sum + item.currentBalance, 0);

  return ok({ items, totalPrincipal });
}

export async function createSavingsAccountAction(input: unknown) {
  const parsed = createSavingsAccountSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ");
  }

  const data = parsed.data;
  if (data.initialDeposit > 0 && !data.sourceWalletId) {
    return fail("Chọn ví nguồn để gửi tiền");
  }

  const userId = await requireUserId();
  const startDate = new Date(data.startDate);
  if (Number.isNaN(startDate.getTime())) {
    return fail("Ngày gửi không hợp lệ");
  }
  const maturityDate = computeMaturityDate(startDate, data.termMonths);

  let source: WalletClient | null = null;
  if (data.initialDeposit > 0) {
    const sourceWallet = await Wallet.findOne({
      _id: data.sourceWalletId,
      userId,
      isArchived: false,
      type: { $ne: "savings" },
    });
    if (!sourceWallet) {
      return fail("Không tìm thấy ví nguồn");
    }
    if (sourceWallet.currentBalance < data.initialDeposit) {
      return fail("Số dư ví nguồn không đủ");
    }
    source = serializeDoc<WalletClient>(sourceWallet);
  }

  try {
    const created = await withMongoTransaction(async (session) => {
      const count = await Wallet.countDocuments({ userId }).session(session);
      const [wallet] = await Wallet.create(
        [
          {
            userId: new mongoose.Types.ObjectId(userId),
            name: data.name,
            type: "savings",
            icon: "MdSavings",
            color: "#0d9488",
            initialBalance: 0,
            currentBalance: 0,
            includeInTotal: true,
            sortOrder: count,
            isArchived: false,
          },
        ],
        { session },
      );

      const [account] = await SavingsAccount.create(
        [
          {
            userId: new mongoose.Types.ObjectId(userId),
            walletId: wallet._id,
            name: data.name,
            bankName: data.bankName ?? "",
            interestRate: data.interestRate,
            termMonths: data.termMonths,
            startDate,
            maturityDate,
            status: "active",
            note: data.note ?? "",
          },
        ],
        { session },
      );

      if (data.initialDeposit > 0 && source) {
        await createTransfer(session, userId, {
          fromWalletId: source.id,
          toWalletId: String(wallet._id),
          amount: data.initialDeposit,
          occurredAt: startDate,
          note: data.note || `Gửi tiết kiệm: ${data.name}`,
        });
      }

      return { account, walletId: String(wallet._id), balance: data.initialDeposit };
    });

    revalidateSavings();
    return ok(
      toClient(
        created.account.toObject() as unknown as Record<string, unknown>,
        created.balance,
      ),
    );
  } catch (error) {
    console.error(error);
    return fail("Không tạo được sổ tiết kiệm");
  }
}

export async function depositSavingsAction(input: unknown) {
  const parsed = depositSavingsSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ");
  }

  const userId = await requireUserId();
  const account = await SavingsAccount.findOne({
    _id: parsed.data.id,
    userId,
    status: "active",
  });
  if (!account) {
    return fail("Không tìm thấy sổ tiết kiệm");
  }

  const source = await Wallet.findOne({
    _id: parsed.data.sourceWalletId,
    userId,
    isArchived: false,
    type: { $ne: "savings" },
  });
  if (!source) {
    return fail("Không tìm thấy ví nguồn");
  }
  if (source.currentBalance < parsed.data.amount) {
    return fail("Số dư ví nguồn không đủ");
  }

  const savingsWallet = await Wallet.findOne({
    _id: account.walletId,
    userId,
    isArchived: false,
    type: "savings",
  });
  if (!savingsWallet) {
    return fail("Không tìm thấy ví tiết kiệm");
  }

  const occurredAt = new Date(parsed.data.occurredAt ?? Date.now());

  try {
    await withMongoTransaction(async (session) => {
      await createTransfer(session, userId, {
        fromWalletId: String(source._id),
        toWalletId: String(savingsWallet._id),
        amount: parsed.data.amount,
        occurredAt,
        note: parsed.data.note || `Gửi thêm: ${account.name}`,
      });
    });
    revalidateSavings();
    return ok();
  } catch (error) {
    console.error(error);
    return fail("Không gửi được tiền vào sổ");
  }
}

export async function withdrawSavingsAction(input: unknown) {
  const parsed = withdrawSavingsSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ");
  }

  const userId = await requireUserId();
  const account = await SavingsAccount.findOne({
    _id: parsed.data.id,
    userId,
    status: "active",
  });
  if (!account) {
    return fail("Không tìm thấy sổ tiết kiệm");
  }

  const dest = await Wallet.findOne({
    _id: parsed.data.toWalletId,
    userId,
    isArchived: false,
    type: { $ne: "savings" },
  });
  if (!dest) {
    return fail("Không tìm thấy ví nhận");
  }

  const savingsWallet = await Wallet.findOne({
    _id: account.walletId,
    userId,
    type: "savings",
  });
  if (!savingsWallet) {
    return fail("Không tìm thấy ví tiết kiệm");
  }
  if (savingsWallet.currentBalance < parsed.data.amount) {
    return fail("Số dư sổ không đủ");
  }

  const occurredAt = new Date(parsed.data.occurredAt ?? Date.now());

  try {
    await withMongoTransaction(async (session) => {
      await createTransfer(session, userId, {
        fromWalletId: String(savingsWallet._id),
        toWalletId: String(dest._id),
        amount: parsed.data.amount,
        occurredAt,
        note: parsed.data.note || `Rút tiết kiệm: ${account.name}`,
      });
    });
    revalidateSavings();
    return ok();
  } catch (error) {
    console.error(error);
    return fail("Không rút được tiền từ sổ");
  }
}

export async function closeSavingsAccountAction(input: unknown) {
  const parsed = closeSavingsAccountSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ");
  }

  const userId = await requireUserId();
  const account = await SavingsAccount.findOne({
    _id: parsed.data.id,
    userId,
    status: "active",
  });
  if (!account) {
    return fail("Không tìm thấy sổ tiết kiệm");
  }

  const dest = await Wallet.findOne({
    _id: parsed.data.toWalletId,
    userId,
    isArchived: false,
    type: { $ne: "savings" },
  });
  if (!dest) {
    return fail("Không tìm thấy ví nhận");
  }

  const savingsWallet = await Wallet.findOne({
    _id: account.walletId,
    userId,
    type: "savings",
  });
  if (!savingsWallet) {
    return fail("Không tìm thấy ví tiết kiệm");
  }

  const occurredAt = new Date(parsed.data.occurredAt ?? Date.now());
  const principal = savingsWallet.currentBalance;
  const interest = settlementInterest({
    principal,
    interestRate: account.interestRate,
    termMonths: account.termMonths,
    startDate: account.startDate,
    maturityDate: account.maturityDate,
    closedAt: occurredAt,
  });

  try {
    await withMongoTransaction(async (session) => {
      if (interest > 0) {
        await Transaction.create(
          [
            {
              userId: new mongoose.Types.ObjectId(userId),
              type: "income",
              amount: interest,
              walletId: savingsWallet._id,
              fromWalletId: null,
              toWalletId: null,
              categoryId: null,
              occurredAt,
              note: `Lãi tiết kiệm: ${account.name}`,
              receiptUrl: null,
              receiptPublicId: null,
            },
          ],
          { session },
        );
        await applyBalanceDelta(
          session,
          userId,
          {
            type: "income",
            amount: interest,
            walletId: String(savingsWallet._id),
          },
          1,
        );
      }

      const total = principal + interest;
      if (total > 0) {
        await createTransfer(session, userId, {
          fromWalletId: String(savingsWallet._id),
          toWalletId: String(dest._id),
          amount: total,
          occurredAt,
          note:
            parsed.data.note ||
            `Tất toán sổ tiết kiệm: ${account.name}${interest > 0 ? ` (gồm lãi ${interest})` : ""}`,
        });
      }

      await SavingsAccount.updateOne(
        { _id: account._id },
        { status: "closed" },
        { session },
      );
      await Wallet.updateOne(
        { _id: savingsWallet._id },
        { isArchived: true, includeInTotal: false },
        { session },
      );
    });

    revalidateSavings();
    return ok({ interest, principal, total: principal + interest });
  } catch (error) {
    console.error(error);
    return fail("Không tất toán được sổ");
  }
}

export async function previewCloseInterestAction(id: string) {
  const userId = await requireUserId();
  const account = await SavingsAccount.findOne({
    _id: id,
    userId,
    status: "active",
  });
  if (!account) {
    return fail("Không tìm thấy sổ tiết kiệm");
  }
  const savingsWallet = await Wallet.findOne({
    _id: account.walletId,
    userId,
  });
  const principal = savingsWallet?.currentBalance ?? 0;
  const interest = settlementInterest({
    principal,
    interestRate: account.interestRate,
    termMonths: account.termMonths,
    startDate: account.startDate,
    maturityDate: account.maturityDate,
  });
  return ok({ principal, interest, total: principal + interest });
}

const SAVINGS_ALREADY_DELETED = "SAVINGS_ALREADY_DELETED";

async function findOwnedAccount(userId: string, id: string) {
  if (!mongoose.isValidObjectId(id)) {
    return null;
  }
  return SavingsAccount.findOne({ _id: id, userId });
}

function relatedTxFilter(userId: string, walletId: mongoose.Types.ObjectId) {
  return {
    userId,
    $or: [{ walletId }, { fromWalletId: walletId }, { toWalletId: walletId }],
  };
}

export async function previewDeleteSavingsAction(id: string) {
  if (!mongoose.isValidObjectId(id)) {
    return fail("Dữ liệu không hợp lệ");
  }
  const userId = await requireUserId();
  const account = await findOwnedAccount(userId, id);
  if (!account) {
    return fail("Không tìm thấy sổ tiết kiệm");
  }
  const transactionCount = await Transaction.countDocuments(
    relatedTxFilter(userId, account.walletId),
  );
  return ok({ transactionCount });
}

export async function deleteSavingsAccountAction(id: string) {
  if (!mongoose.isValidObjectId(id)) {
    return fail("Dữ liệu không hợp lệ");
  }
  const userId = await requireUserId();
  const account = await findOwnedAccount(userId, id);
  if (!account) {
    return fail("Không tìm thấy sổ tiết kiệm");
  }

  try {
    const deletedTransactions = await withMongoTransaction(async (session) => {
      const removed = await SavingsAccount.deleteOne(
        { _id: account._id, userId },
        { session },
      );
      if (removed.deletedCount === 0) {
        throw new Error(SAVINGS_ALREADY_DELETED);
      }
      const txs = await Transaction.find(
        relatedTxFilter(userId, account.walletId),
      ).session(session);
      for (const tx of txs) {
        await applyBalanceDelta(
          session,
          userId,
          {
            type: tx.type,
            amount: tx.amount,
            walletId: tx.walletId ? String(tx.walletId) : null,
            fromWalletId: tx.fromWalletId ? String(tx.fromWalletId) : null,
            toWalletId: tx.toWalletId ? String(tx.toWalletId) : null,
          },
          -1,
        );
        await tx.deleteOne({ session });
      }
      await Wallet.deleteOne({ _id: account.walletId, userId }, { session });
      return txs.length;
    });

    revalidateSavings();
    revalidatePath("/reports");
    revalidatePath("/budgets");
    return ok({ deletedTransactions });
  } catch (error) {
    if (error instanceof Error && error.message === SAVINGS_ALREADY_DELETED) {
      return fail("Không tìm thấy sổ tiết kiệm");
    }
    console.error(error);
    return fail("Không xoá được sổ tiết kiệm");
  }
}
