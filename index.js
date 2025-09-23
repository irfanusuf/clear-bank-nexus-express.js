const express  = require("express")
const userController = require("./controllers/userModule")
const customerBankingController = require("./controllers/customerBankingModule")
const adminController = require("./controllers/adminModule")
const { connectDB } = require("./config/connDb")
const isAuthorised = require("./middlwares/isAuthorised");
const cors = require ("cors")
const bodyParser = require("body-parser")
const dotenv = require('dotenv');
const isUserAuthorised = require("./middlwares/isUserAuthorised")
const isAdminAuthorised = require("./middlwares/isAdminAuthorised")
dotenv.config();
const app = express()
const port = process.env.PORT
connectDB()
app.use(cors())
app.use(bodyParser.json())

// user module 
app.post("/auth/signup" , userController.userSignUp)
app.get("/auth/user" ,  isAuthorised() ,  userController.getMyAccount)  
app.post("/auth/login" , userController.userLogin)
app.post("/auth/forgot-password" , userController.forgotPassword)
app.post("/auth/reset-password" , userController.resetPassword)
app.post("/auth/change-password" , isAuthorised(),  userController.changePassword)
app.get("/auth/verify-user" ,isUserAuthorised)


// customer Banking Module 
app.get("/customer/account", isAuthorised(), customerBankingController.getMyAccount);
app.get("/customer/account/balance", isAuthorised(), customerBankingController.getMyBalance);
app.post("/customer/transactions/deposit", isAuthorised(), customerBankingController.deposit);
app.post("/customer/transactions/withdraw", isAuthorised(), customerBankingController.withdraw);
app.post("/customer/transactions/transfer", isAuthorised(), customerBankingController.transfer);
app.get("/customer/transactions", isAuthorised(), customerBankingController.getMyTransactions);


// Admin Module 
// RBAC: admin only
app.get("/auth/verify-admin" ,isAdminAuthorised)
app.get("/admin/transactions", isAuthorised(["admin"]), adminController.getTransactions);
app.get("/admin/transactions/:id", isAuthorised(["admin"]), adminController.getTransactionById);
app.get("/admin/accounts", isAuthorised(["admin"]), adminController.getAccounts);
app.get("/admin/account/get/:id", isAuthorised(["admin"]), adminController.getAccountById);
app.post("/admin/account/create", isAuthorised(["admin"]), adminController.createAccount);
app.patch("/admin/account/update/:id", isAuthorised(["admin"]), adminController.updateAccount);
app.delete("/admin/account/delete/:id", isAuthorised(["admin"]), adminController.deleteAccount);
app.delete("/admin/account/reset/credit/:id", isAuthorised(["admin"]), adminController.resetCreditLimit);


app.listen(port , (console.log(`Server listening on port ${port}`)))