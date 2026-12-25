const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const css = fs.readFileSync(path.join(__dirname, "../assets/anzupop-status-v1.css"), "utf8");
const luminance = hex => {
  const [r,g,b] = hex.match(/../g).map(v => parseInt(v,16)/255).map(v => v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4);
  return .2126*r + .7152*g + .0722*b;
};
function ratio(a,b) {
  const [x,y] = [luminance(a),luminance(b)].sort((a,b)=>b-a);
  return (x+.05)/(y+.05);
}
const values = block => Object.fromEntries([...block.matchAll(/(--az-[\w-]+):\s*#([\da-f]{6})\b/gi)].map(m=>[m[1],m[2]]));
const light = values(css.match(/:root\s*\{([^}]+)}/)[1]);
const dark = {...light,...values(css.match(/@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([^}]+)}/)[1])};
assert.match(css,/main article\.down-active\s*\{[^}]*background:\s*var\(--az-incident-bg\)\s*!important;[^}]*color:\s*var\(--az-incident-text\)\s*!important;/);
assert.match(css,/main article\.down-active\.degraded\s*\{[^}]*--az-incident-bg:\s*var\(--az-warn-bg\);[^}]*--az-incident-text:\s*var\(--az-incident-warn-text\);/);
assert.match(css,/main article\.down-active h4, main article\.down-active a\s*\{\s*color:\s*inherit\s*!important;/);
for (const [theme,palette] of Object.entries({light,dark})) {
  for (const [state,foreground,background] of [["outage","--az-incident-down-text","--az-down-bg"],["degraded","--az-incident-warn-text","--az-warn-bg"]]) {
    assert.ok(palette[foreground] && palette[background]);
    const contrast = ratio(palette[foreground],palette[background]);
    assert.ok(contrast >= 7, theme + " " + state + " contrast is " + contrast);
    console.log(theme + " " + state + " text contrast " + contrast.toFixed(2) + ":1");
  }
}
