import { createEndpoint } from "../repositories/endpoints.ts";
import { destination, DestinationError } from "./destination.ts";

export async function registerEndpoint(userId: string, input: { name: string; url: string }) {
  try {
    await destination(input.url);
  } catch (error) {
    if (error instanceof DestinationError) return;
    throw error;
  }
  return createEndpoint(userId, input.name, input.url);
}
