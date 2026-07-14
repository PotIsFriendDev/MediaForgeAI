#!/usr/bin/env node
// CLI entry point.
import { run } from './index.js';
run(process.argv.slice(2)).then(code => process.exit(code), err => {
    console.error('Unexpected error:', err);
    process.exit(1);
});
//# sourceMappingURL=main.js.map