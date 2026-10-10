import OpenAI from "openai";
import { openAIConfig } from "./config";

export const openai = new OpenAI(openAIConfig());
