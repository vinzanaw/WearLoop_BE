import express from "express";
import authRouter from "./routes/auth/auth.routes";
import productsRouter from "./routes/products/products.route";
import categoriesRouter from "./routes/categories/categories.route";
import ordersRouter from './routes/orders/order.route';
import userRouter from './routes/user/user.route';
import reportsRouter from './routes/reports/report.route';
import adminRouter from './routes/admin/admin.route';
import paymentRouter from './routes/payment/payment.routes';
import cors from 'cors';

const app = express();
const port = 3000;

app.use(cors());
app.use(express.json());

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/products", productsRouter);
app.use("/api/v1/categories", categoriesRouter);
app.use("/api/v1/orders", ordersRouter);
app.use("/api/v1/user", userRouter);
app.use("/api/v1/reports", reportsRouter);
app.use("/api/v1/admin", adminRouter);
app.use("/api/v1/payment", paymentRouter);
    
app.get("/", (req, res) => {
    res.send("Hello Cantik!");
});

if (process.env.VERCEL !== '1') {
    app.listen(port, () => {
        console.log(`Server running on http://localhost:${port}`);
    });
} else {
    console.log("Running on Vercel Serverless");
}

export default app;