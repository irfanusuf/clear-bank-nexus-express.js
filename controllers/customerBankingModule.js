const Account = require("../models/accountModel")
const Transaction = require("../models/transactionModel")
const mongoose = require("mongoose")

exports.getMyAccount = async (req, res) => {
  try {
    const account = await Account.findOne({ userId: req.user.userId })

    res.json({payload : account})
  } catch (error) {
    res.status(500).json({ message: "Server error" })
  }
}

exports.getMyBalance = async (req, res) => {
  try {
    const { accountId } = req.query
    const query = { userId: req.user.userId }
    if (accountId) query._id = accountId

    const accounts = await Account.find(query)
    const currencyBreakdown = {}
    let totalBalance = 0

    accounts.forEach(acc => {
      currencyBreakdown[acc.currency] = (currencyBreakdown[acc.currency] || 0) + acc.balance
      totalBalance += acc.balance
    })

    res.json({ totalBalance, currencyBreakdown })
  } catch (error) {
    res.status(500).json({ message: "Server error" })
  }
}

exports.deposit = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const { amount, description } = req.body;
    const userId = req.user.userId;

    const account = await Account.findOne({ userId }).session(session);

    if (!account || account.status !== "active") {
      await session.abortTransaction();
      return res.status(404).json({ message: "Account not found or closed" });
    }

    // ✅ Check remaining credit
    const remainingCredit = account.creditLimit - account.creditUsed;
    if (amount > remainingCredit) {
      await session.abortTransaction();
      return res.status(400).json({
        message: `Deposit limit exceeded. You can only deposit up to ${remainingCredit} more.`,
      });
    }

    // Update account balance and credit used
    const balanceBefore = account.balance;
    account.balance += amount;
    account.creditUsed += amount; // track how much of the credit has been consumed
    await account.save({ session });

    const txn = await Transaction.create(
      [
        {
          accountId: account._id,
          userId,
          type: "deposit",
          amount,
          balanceBefore,
          balanceAfter: account.balance,
          status: "success",
          reason: description || null,
        },
      ],
      { session }
    );

    await session.commitTransaction();
    session.endSession();

    res.json({
      transactionId: txn[0]._id,
      accountId: account._id,
      amount,
      balanceAfter: account.balance,
      creditRemaining: account.creditLimit - account.creditUsed, // ✅ return remaining credit
    });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

exports.withdraw = async (req, res) => {
  const session = await mongoose.startSession()
  session.startTransaction()
  try {
    const { accountId, amount, note } = req.body
    const userId = req.user.userId

    const account = await Account.findOne({ _id: accountId, userId }).session(session)
    if (!account || account.status !== "open") {
      await session.abortTransaction()
      return res.status(404).json({ message: "Account not found or closed" })
    }

    if (account.balance < amount) {
      await session.abortTransaction()
      return res.status(422).json({ message: "INSUFFICIENT_FUNDS" })
    }

    const balanceBefore = account.balance
    account.balance -= amount
    await account.save({ session })

    const txn = await Transaction.create([{
      accountId: account._id,
      userId,
      type: "withdraw",
      amount,
      balanceBefore,
      balanceAfter: account.balance,
      status: "success",
      reason: note || null
    }], { session })

    await session.commitTransaction()
    session.endSession()

    res.json({
      transactionId: txn[0]._id,
      accountId: account._id,
      amount,
      balanceAfter: account.balance
    })
  } catch (error) {
    await session.abortTransaction()
    session.endSession()
    res.status(500).json({ message: "Server error" })
  }
}

exports.getMyTransactions = async (req, res) => {
  try {
    const { accountId, type, from, to, limit = 20, skip = 0, sort = "-createdAt" } = req.query


    const query = { userId: req.user.userId }
    if (accountId) query.accountId = accountId
    if (type) query.type = type
    if (from || to) query.createdAt = {}
    if (from) query.createdAt.$gte = new Date(from)
    if (to) query.createdAt.$lte = new Date(to)

    const [transactions, total] = await Promise.all([
      Transaction.find(query)
        .sort(sort)
        .skip(parseInt(skip))
        .limit(parseInt(limit)),
      Transaction.countDocuments(query)
    ])

    res.json({ transactions, total, limit: parseInt(limit), skip: parseInt(skip) })
  } catch (error) {
    res.status(500).json({ message: "Server error" })
  }
}

exports.transfer = async (req, res) => {
  try {
    const { recipientAccount, amount, description, idempotencyKey } = req.body;
    const senderUserId = req.user && req.user.userId;
    const transferAmount = Number(amount);

    // Basic validation BEFORE starting a session
    if (!senderUserId) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    if (!recipientAccount || Number.isNaN(transferAmount) || transferAmount <= 0) {
      return res.status(400).json({ message: "Invalid recipient or amount" });
    }

    const session = await mongoose.startSession();
    try {
      const result = await session.withTransaction(async () => {
        // fetch sender account (assumes one account per user; if multiple, change lookup)
        const senderAccount = await Account.findOne({ userId: senderUserId }).session(session);
        if (!senderAccount) {
          const err = new Error("Sender account not found");
          err.status = 404;
          throw err;
        }

        // fetch recipient account by accountNumber
        const recipientAccountDoc = await Account.findOne({ accountNumber: recipientAccount }).session(session);
        if (!recipientAccountDoc) {
          const err = new Error("Recipient account not found");
          err.status = 404;
          throw err;
        }

        // --- Prevent transferring to the same account ---
        if (recipientAccountDoc._id.equals(senderAccount._id)) {
          const err = new Error("Cannot transfer to your own account");
          err.status = 400;
          throw err;
        }

        // Check sender funds
        if (senderAccount.balance < transferAmount) {
          const err = new Error("Insufficient balance");
          err.status = 400;
          throw err;
        }

        // Idempotency: if client provided a key, avoid double-processing
        if (idempotencyKey) {
          const existingTx = await Transaction.findOne({ idempotencyKey }).session(session);
          if (existingTx) {
            // Return the existing transaction (or a helpful response)
            return { idempotent: true, transaction: existingTx };
          }
        }

        // Perform debit (sender)
        const senderBalanceBefore = senderAccount.balance;
        senderAccount.balance = senderBalanceBefore - transferAmount;
        await senderAccount.save({ session });

        const withdrawTx = await Transaction.create(
          [
            {
              accountId: senderAccount._id,
              userId: senderAccount.userId,
              type: "withdraw",
              amount: transferAmount,
              balanceBefore: senderBalanceBefore,
              balanceAfter: senderAccount.balance,
              status: "success",
              reason: description || `Transfer to ${recipientAccountDoc.accountNumber}`,
              idempotencyKey: idempotencyKey || undefined,
              meta: { counterpartyAccountId: recipientAccountDoc._id },
            },
          ],
          { session }
        );

        // Perform credit (recipient)
        const recipientBalanceBefore = recipientAccountDoc.balance;
        recipientAccountDoc.balance = recipientBalanceBefore + transferAmount;
        await recipientAccountDoc.save({ session });

        const depositTx = await Transaction.create(
          [
            {
              accountId: recipientAccountDoc._id,
              userId: recipientAccountDoc.userId,
              type: "deposit",
              amount: transferAmount,
              balanceBefore: recipientBalanceBefore,
              balanceAfter: recipientAccountDoc.balance,
              status: "success",
              reason: description || `Transfer from ${senderAccount.accountNumber}`,
              // optional: use a separate recipient idempotencyKey if desired
              idempotencyKey: idempotencyKey ? `${idempotencyKey}-rcpt` : undefined,
              meta: { counterpartyAccountId: senderAccount._id },
            },
          ],
          { session }
        );

        return { withdraw: withdrawTx[0], deposit: depositTx[0] };
      }); // end withTransaction

      // If idempotent return existing record
      if (result && result.idempotent) {
        return res.status(200).json({ message: "Already processed", data: result.transaction });
      }

      return res.status(200).json({ message: "Transfer successful", data: result });
    } finally {
      session.endSession();
    }
  } catch (err) {
    console.error("Transfer error:", err);
    const status = err.status || 500;
    return res.status(status).json({ message: err.message || "Transfer failed" });
  }
};