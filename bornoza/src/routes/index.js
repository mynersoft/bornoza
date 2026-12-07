import { Router } from "express";
import adminRoutes from "./admin.routes.js";
import adminV1Routes from "./adminV1.routes.js";
import aiRoutes from "./ai.routes.js";
import authRoutes from "./auth.routes.js";
import callsRoutes from "./calls.routes.js";
import chatRoutes from "./chat.routes.js";
import coursesRoutes from "./courses.routes.js";
import healthRoutes from "./health.routes.js";
import patternsRoutes from "./patterns.routes.js";
import paymentsRoutes from "./payments.routes.js";
import readingRoutes from "./reading.routes.js";
import studentRoutes from "./student.routes.js";
import vocabularyRoutes from "./vocabulary.routes.js";

const apiRouter = Router();

apiRouter.use("/v1", healthRoutes);
apiRouter.use("/v1/auth", authRoutes);
apiRouter.use("/v1/student", studentRoutes);
apiRouter.use("/v1/ai", aiRoutes);
apiRouter.use("/v1/patterns", patternsRoutes);
apiRouter.use("/v1/reading", readingRoutes);
apiRouter.use("/v1/admin", adminV1Routes);

apiRouter.use("/calls", callsRoutes);
apiRouter.use("/chat", chatRoutes);
apiRouter.use("/payments", paymentsRoutes);
apiRouter.use("/vocabulary", vocabularyRoutes);
apiRouter.use("/admin", adminRoutes);
apiRouter.use("/", coursesRoutes);

export default apiRouter;
