// models/Account.js
const mongoose = require('mongoose');

const accountSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User', 
      required: true,
    },
    accountNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ['savings', 'current'],
      required: true,
    },
    currency: {
      type: String,
      required: true,
      default: 'INR',
      uppercase: true,
    },
    balance: {
      type: Number,
      default: 0,
      min: 0,
    },

     creditLimit: { type: Number, default: 40000 },
     creditUsed: { type: Number, default: 0 },

    status: {
      type: String,
      enum: ['active', 'inactive' , 'frozen' , 'closed'],
      default: 'active',
    },
    closedAt: {
      type: Date,
    },
  },
  {
    timestamps: true, 
  }
);



const Account = mongoose.model('Account', accountSchema);

module.exports = Account;
