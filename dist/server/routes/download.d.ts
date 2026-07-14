import { type FastifyInstance } from 'fastify';
import { FileManager } from '../services/file-manager.js';
import { TaskQueue } from '../services/task-queue.js';
export declare function registerDownloadRoute(app: FastifyInstance, fm: FileManager, tq: TaskQueue): void;
