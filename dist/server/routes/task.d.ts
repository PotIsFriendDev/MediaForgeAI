import { type FastifyInstance } from 'fastify';
import { TaskQueue } from '../services/task-queue.js';
export declare function registerTaskRoute(app: FastifyInstance, tq: TaskQueue): void;
