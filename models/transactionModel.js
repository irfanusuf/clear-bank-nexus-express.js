
const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema(
  {
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account', // Reference to the Account model
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User', // Reference to the User model
      required: true,
    },
    type: {
      type: String,
      enum: ['deposit', 'withdraw'],
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    balanceBefore: {
      type: Number,
      required: true,
      min: 0,
    },
    balanceAfter: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ['success', 'failed'],
      required: true,
    },
    reason: {
      type: String,
      trim: true,
    },
    idempotencyKey: {
      type: String,
      unique: true,
      sparse: true, 
      trim: true,
    },
    meta: {
      type: mongoose.Schema.Types.Mixed, 
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false }, 
  }
);

transactionSchema.index({ accountId: 1, createdAt: -1 }); 

const Transaction = mongoose.model('Transaction', transactionSchema);

module.exports = Transaction;
