const Account = require("../models/accountModel")
const Transaction = require("../models/transactionModel")
const mongoose = require("mongoose")

exports.getMyAccounts = async (req, res) => {
  try {
    const accounts = await Account.find({ userId: req.user.userId })
    res.json(accounts.map(acc => ({
      id: acc._id,
      accountNumber: acc.accountNumber,
      type: acc.type,
      currency: acc.currency,
      balance: acc.balance,
      status: acc.status,
      createdAt: acc.createdAt
    })))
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

    const balanceBefore = account.balance
    account.balance += amount
    await account.save({ session })

    const txn = await Transaction.create([{
      accountId: account._id,
      userId,
      type: "deposit",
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

    const [items, total] = await Promise.all([
      Transaction.find(query)
        .sort(sort)
        .skip(parseInt(skip))
        .limit(parseInt(limit)),
      Transaction.countDocuments(query)
    ])

    res.json({ items, total, limit: parseInt(limit), skip: parseInt(skip) })
  } catch (error) {
    res.status(500).json({ message: "Server error" })
  }
}
