process.on("beforeExit", code => console.error("[DIAG] beforeExit:", code));
process.on("exit", code => console.error("[DIAG] exit:", code));

const originalExit = process.exit;
process.exit = function(code) {
  console.error("[DIAG] process.exit called:", code);
  console.trace("[DIAG] exit stack");
  return originalExit.call(process, code);
};

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => console.error("[DIAG] received signal:", signal));
}

await import("./server.ts");
