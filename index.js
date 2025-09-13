const express  = require("express")
const userController = require("./controllers/userModule")
const customerBankingController = require("./controllers/customerBankingModule")
const adminController = require("./controllers/adminModule")
const { connectDB } = require("./config/connDb")
const isAuthorised = require("./middlwares/isAuthorised");
const cors = require ("cors")
const bodyParser = require("body-parser")
const dotenv = require('dotenv');
dotenv.config();
const app = express()
const port = process.env.PORT

connectDB()

app.use(cors())
app.use(bodyParser.json())



// user module 
app.post("/auth/signup" , userController.userSignUp)


app.get("/auth/me" ,  isAuthorised() ,  userController.getMyAccount)
app.post("/auth/login" , userController.userLogin)
app.post("/auth/forgot-password" , userController.forgotPassword)
app.post("/auth/reset-password" , userController.resetPassword)
app.post("/auth/change-password" , isAuthorised(),  userController.changePassword)


// customer Banking Module 
app.get("/accounts/me", isAuthorised(), customerBankingController.getMyAccounts);

app.get("/accounts/me/balance", isAuthorised(), customerBankingController.getMyBalance);

app.post("/transactions/deposit", isAuthorised(), customerBankingController.deposit);
app.post("/transactions/withdraw", isAuthorised(), customerBankingController.withdraw);
app.get("/transactions/me", isAuthorised(), customerBankingController.getMyTransactions);


// Admin Module 
// RBAC: admin only
app.get("/transactions", isAuthorised(["admin"]), adminController.getTransactions);
app.get("/transactions/:id", isAuthorised(["admin"]), adminController.getTransactionById);
app.get("/accounts", isAuthorised(["admin"]), adminController.getAccounts);
app.get("/accounts/:id", isAuthorised(["admin"]), adminController.getAccountById);
app.post("/accounts", isAuthorised(["admin"]), adminController.createAccount);
app.patch("/accounts/:id", isAuthorised(["admin"]), adminController.updateAccount);
app.delete("/accounts/:id", isAuthorised(["admin"]), adminController.deleteAccount);


app.listen(port , (console.log(`Server listening on port ${port}`)))