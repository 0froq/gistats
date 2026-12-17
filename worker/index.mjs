import { createWorkerHandler } from "./handler.mjs";

const handler = createWorkerHandler();

export default {
  fetch(request, env) {
    return handler(request, env);
  },
};
