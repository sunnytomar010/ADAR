// Test file for tampering detection - MODIFIED
console.log("Modified content - this should trigger file tampering alert");

function test() {
    return "Hello World - TAMPERED!";
}

// Additional code to ensure file change is detected
const newVariable = "This is a tampering test";
