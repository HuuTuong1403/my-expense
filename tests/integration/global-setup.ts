import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  interface ProvidedContext {
    mongoUri: string;
  }
}

// Mongo transactions need a replica set. One temporary server serves every file.
export default async function setup(project: TestProject) {
  const server = await MongoMemoryReplSet.create({
    binary: { version: "7.0.24" },
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  project.provide("mongoUri", server.getUri());
  return async () => {
    await server.stop();
  };
}
