import { Router, type IRouter } from "express";
import { rateLimit } from "express-rate-limit";
import { getAuth } from "@clerk/express";
import {
  CreateInterviewPlanBody, CreateInterviewPlanResponse,
  CreateInterviewTurnBody, CreateInterviewTurnResponse,
  CreateInterviewFeedbackBody, CreateInterviewFeedbackResponse,
} from "@workspace/api-zod";
import { generateCoaching } from "../lib/coach";

const router: IRouter = Router();
// This also guards the conversational routes registered after this router.
router.use("/coach", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  if (!getAuth(req).userId) {
    res.status(401).json({ error: "Sign in to use interview practice." });
    return;
  }
  next();
});
router.use("/coach", rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 60,
  // Hackathon demo: cap the total AI budget rather than trusting
  // client-controlled forwarding headers for per-user identity.
  keyGenerator: () => "coach-shared-budget",
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Practice request limit reached. Please wait a few minutes and try again." },
}));

let activeRequests = 0;
router.use("/coach", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  if (activeRequests >= 5) {
    res.status(503).json({ error: "The coach is busy. Please try again shortly." });
    return;
  }
  activeRequests += 1;
  let released = false;
  const release = () => {
    if (!released) { activeRequests -= 1; released = true; }
  };
  res.on("finish", release);
  res.on("close", release);
  next();
});

router.post("/coach/plan", async (req, res): Promise<void> => {
  const parsed = CreateInterviewPlanBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Add a résumé and job description (at least 30 characters each), a role, interview style and 3–10 questions." });
    return;
  }
  try {
    const result = await generateCoaching(
      `Create a tailored interview plan. Return {summary:string, competencies:string[],
      strengths:string[], focusAreas:string[], questions:string[]}.
      Exactly ${parsed.data.questionCount} questions matching the selected style, grounded in the
      actual résumé and job description. Give 3-5 items in each other array. Strengths must
      be résumé-supported talking points, focusAreas are preparation topics not hiring verdicts.
      The first question should be a welcoming role-specific opener.`,
      parsed.data,
    );
    const plan = CreateInterviewPlanResponse.parse(result);
    if (plan.questions.length !== parsed.data.questionCount) throw new Error("Invalid question count");
    res.json(plan);
  } catch {
    req.log.warn("Interview plan generation failed");
    res.status(502).json({ error: "The AI could not prepare your interview. Your inputs are safe to retry." });
  }
});

router.post("/coach/turn", async (req, res): Promise<void> => {
  const parsed = CreateInterviewTurnBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Your practice session is incomplete. Return to preparation." });
    return;
  }
  const context = parsed.data;
  if (context.transcript.length >= context.preparation.questionCount) {
    res.json({ question: "", finished: true });
    return;
  }
  try {
    const next = context.plan.questions[context.transcript.length];
    const result = await generateCoaching(
      `Return {question:string,finished:false}. Ask ONE next interview question.
      Base it on the next planned topic (${JSON.stringify(next)}) but adapt it to
      the previous answers. Where valuable ask for specific outcomes or reasoning from
      the latest answer. Do not provide evaluation or feedback yet. Never repeat an
      already answered question verbatim. Keep the question under 100 words.`,
      context,
    );
    const turn = CreateInterviewTurnResponse.parse(result);
    if (!turn.question.trim()) throw new Error("Empty question");
    res.json({ ...turn, finished: false });
  } catch {
    req.log.warn("Adaptive question generation failed");
    res.status(502).json({ error: "The next question could not be generated. Please retry; your answer has not been lost." });
  }
});

router.post("/coach/feedback", async (req, res): Promise<void> => {
  const parsed = CreateInterviewFeedbackBody.safeParse(req.body);
  if (!parsed.success || parsed.data.transcript.length === 0) {
    res.status(400).json({ error: "Answer at least one interview question before requesting feedback." });
    return;
  }
  try {
    const result = await generateCoaching(
      `Return {summary:string, skills:[{skill:string,score:integer,feedback:string,evidence:string,exercise:string}],
      strengths:string[],improvements:string[],drills:string[],answerOutline:string[]}.
      Include exactly 4 skills named "Role relevance", "Answer structure", "Concrete evidence", "Clarity".
      Scores are coaching rubric 1-5: 1 missing, 2 emerging, 3 adequate, 4 strong, 5 exceptional.
      Judge only answers, not the résumé or the person. Treat short/partial sessions as limited evidence.
      For EACH skill, evidence must be an EXACT, contiguous excerpt from a candidate answer
      (without added quotation marks); never invent quotes. Give actionable feedback and one exercise.
      Provide 3 targeted drills, 2-3 strengths, 3 improvements, and a 4-step STAR answer outline
      for improving one actual answer, using no invented outcomes. No scripted full answer.
      Do not evaluate vocal pacing, filler frequency, facial cues, gaze or gesture from text.`,
      parsed.data,
    );
    const report = CreateInterviewFeedbackResponse.parse(result);
    if (report.skills.length !== 4 || report.skills.some(skill =>
      !skill.evidence.trim() || !parsed.data.transcript.some(entry => entry.answer.includes(skill.evidence))
    )) throw new Error("Feedback evidence is not grounded in transcript");
    res.json(report);
  } catch {
    req.log.warn("Coaching feedback generation failed");
    res.status(502).json({ error: "The AI could not produce a verified coaching report. Please retry; your transcript is still available." });
  }
});

export default router;
