import { Client } from "appwrite";

const endpoint = import.meta.env.VITE_APPWRITE_ENDPOINT;
const projectId = import.meta.env.VITE_APPWRITE_PROJECT_ID;

export const appwriteClient =
  endpoint && projectId ? new Client().setEndpoint(endpoint).setProject(projectId) : null;

let healthCheck: Promise<unknown> | undefined;

/** Runs the Appwrite SDK health check at most once per page load. */
export function pingAppwrite(): Promise<unknown> {
  if (!appwriteClient) return Promise.resolve(null);
  if (!healthCheck) {
    healthCheck = appwriteClient.ping().then(
      (result) => {
        console.info("[appwrite] health check succeeded");
        return result;
      },
      (error: unknown) => {
        healthCheck = undefined;
        console.error("[appwrite] health check failed", error instanceof Error ? error.message : "Unknown error");
        throw error;
      },
    );
  }
  return healthCheck;
}
