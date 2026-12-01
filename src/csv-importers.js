// This experiment supplies well-formed, header-bearing RFC 4180 input.
// Each seeded build changes one interpretation in the same record scanner.
const csvEngines = (() => {
  function records(text, defect) {
    const result = [];
    let fields = [], value = "", quoted = false;
    function endRecord() {
      fields.push(value);
      result.push(fields);
      fields = [];
      value = "";
    }
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (char === '"') {
        if (quoted && text[i + 1] === '"') {
          if (defect !== "discard-literal-quote") value += '"';
          i++;
        } else {
          quoted = !quoted;
        }
      } else if (char === "," && (!quoted || defect === "split-quoted-comma")) {
        fields.push(value);
        value = "";
      } else if (char === "\r" && text[i + 1] === "\n" && (!quoted || defect === "split-physical-lines")) {
        endRecord();
        i++;
      } else {
        value += char;
      }
    }
    if (text && !text.endsWith("\r\n")) endRecord();
    return result.slice(1);
  }
  return {
    A: text => records(text),
    B: text => records(text, "split-physical-lines"),
    C: text => records(text, "discard-literal-quote"),
    D: text => records(text, "split-quoted-comma")
  };
})();
if (typeof module !== "undefined") module.exports = { csvEngines };
