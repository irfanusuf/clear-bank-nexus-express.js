const jwt = require("jsonwebtoken");

const isUserAuthorised = (req, res) => {
  const authHeader = req.headers["authorization"];
  if (!authHeader) {
    return res.status(401).json({ message: "No token provided" });
  }

  const token = authHeader.split(" ")[1];
  if (!token) {
    return res.status(401).json({ message: "Invalid token format" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || "secretkey");

    if (decoded.role === "customer") {
  
      return res.status(200).json({message : "verified !"});
    } else {
      return res.status(403).json({ message: "Forbidden" });
    }
  } catch (err) {
    return res.status(401).json({ message: "Invalid token" });
  }
};

module.exports = isUserAuthorised;
