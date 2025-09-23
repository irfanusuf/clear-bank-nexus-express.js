const Account = require("../models/accountModel");
const Transaction = require("../models/transactionModel");
const User = require("../models/userModel");

exports.getTransactions = async (req, res) => {
  try {
    const { customerId, accountId, type, status, from, to, limit = 50, skip = 0, sort = "-createdAt" } = req.query;

    const query = {};
    if (customerId) query.userId = customerId;
    if (accountId) query.accountId = accountId;
    if (type) query.type = type;
    if (status) query.status = status;
    if (from || to) query.createdAt = {};
    if (from) query.createdAt.$gte = new Date(from);
    if (to) query.createdAt.$lte = new Date(to);

    const transactions = await Transaction.find(query)
      .sort(sort)
      .skip(Number(skip))
      .limit(Number(limit))
      .populate("userId")
      .populate("accountId");
    const total = await Transaction.countDocuments(query);

    res.json({ transactions, total, limit: Number(limit), skip: Number(skip) });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

exports.getTransactionById = async (req, res) => {
  try {
    const tx = await Transaction.findById(req.params.id);
    if (!tx) return res.status(404).json({ message: "Transaction not found" });
    res.json(tx);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

exports.getAccounts = async (req, res) => {
  try {
    const { status, userId, q, limit = 50, skip = 0, sort = "-createdAt" } = req.query;

    const query = {};
    if (status) query.status = status;
    if (userId) query.userId = userId;
    if (q) query.$or = [{ accountNumber: q }, { email: q }];

    const accounts = await Account.find(query).sort(sort).skip(Number(skip)).limit(Number(limit)).populate("userId");
    const total = await Account.countDocuments(query);

    res.json({ accounts, total, limit: Number(limit), skip: Number(skip) });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

exports.getAccountById = async (req, res) => {
  try {
    const account = await Account.findById(req.params.id).populate("userId");
    if (!account) return res.status(404).json({ message: "Account not found" });
    res.json(account);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

exports.createAccount = async (req, res) => {
  try {
    const { userId, type, currency } = req.body;
    const accountNumber = "ACCT" + Date.now();

    const newAccount = await Account.create({
      userId,
      type,
      currency,
      accountNumber,
      balance: 0,
      status: "open"
    });

    res.status(201).json({ id: newAccount._id, accountNumber: newAccount.accountNumber });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

exports.updateAccount = async (req, res) => {
  try {
    const { type, status } = req.body;

    const updated = await Account.findByIdAndUpdate(
      req.params.id,
      { ...(type && { type }), ...(status && { status }) },
      { new: true }
    );

    if (!updated) return res.status(404).json({ message: "Account not found" });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

exports.deleteAccount = async (req, res) => {
  try {
    const updated = await Account.findByIdAndUpdate(
      req.params.id,
      { status: "closed" },
      { new: true }
    );

    if (!updated) return res.status(404).json({ message: "Account not found" });
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};


exports.resetCreditLimit = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const { id } = req.params;

    const account = await Account.findById(id).session(session);

    if (!account) {
      await session.abortTransaction();
      return res.status(404).json({ message: "Account not found" });
    }

    // ✅ Reset creditUsed
    account.creditUsed = 0;
    await account.save({ session });

    await session.commitTransaction();
    session.endSession();

    res.json({
      message: "Credit limit reset successfully",
      accountId: account._id,
      creditLimit: account.creditLimit,
      creditUsed: account.creditUsed,
    });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};
