import { Router, type IRouter } from "express";
import healthRouter from "./health";
import coachRouter from "./coach";
import accountRouter from "./account";
import conversationRouter from "./conversation";
import interviewsRouter from "./interviews";
import realtimeRouter from "./realtime";

const router: IRouter = Router();

router.use(healthRouter);
router.use(accountRouter);
router.use(interviewsRouter);
router.use(realtimeRouter);
router.use(coachRouter);
router.use(conversationRouter);

export default router;
