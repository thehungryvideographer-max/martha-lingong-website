/* Change the blog admin password:  node set-password.js [new-password] */
const store = require("./lib/store");
const config = store.loadConfig();

function finish(next) {
  if (!next || next.length < 8) {
    console.log("Use at least 8 characters. Nothing was changed.");
    process.exit(1);
  }
  if (process.env.BLOG_PASSWORD) {
    console.log("Password is controlled by the BLOG_PASSWORD environment variable; change it there.");
    process.exit(1);
  }
  store.setPassword(config, next);
  store.clearSessions();
  try { require("node:fs").unlinkSync(store.FIRST_PASSWORD_PATH); } catch {}
  console.log("Password updated. Anyone logged in must log in again.");
}

if (process.argv[2]) {
  finish(process.argv[2]);
} else {
  const readline = require("node:readline");
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.question("New password (at least 8 characters): ", (answer) => {
    rl.close();
    finish(answer.trim());
  });
}
