import { type FastifyInstance } from 'fastify';
import { FileManager } from '../services/file-manager.js';
export declare function registerUploadRoute(app: FastifyInstance, fm: FileManager): void;
