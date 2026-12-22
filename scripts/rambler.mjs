import { manage } from '../src/accounts.mjs';
const [action,name] = process.argv.slice(2);
if (!name || !['add','remove','reset','promote','demote','admin'].includes(action)) {
  console.error('Usage: npm run rambler -- add|reset|remove|promote|demote|admin username');
  process.exit(1);
}
try {
  const password = await manage(action,name);
  console.log(password ? `Password for ${name} (save now): ${password}` : `Completed ${action} for ${name}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
