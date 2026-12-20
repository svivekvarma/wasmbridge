const links = [
  ["index.html", "Home"],
  ["start.html", "Getting started"],
  ["examples.html", "Examples"],
  ["workloads.html", "Workloads"],
  ["types.html", "Types"],
  ["playground.html", "Playground"],
  ["compatibility.html", "Compatibility"],
  ["architecture.html", "Architecture"],
  ["roadmap.html", "Roadmap"],
  ["status.html", "Status"],
];
const current = location.pathname.split("/").pop() || "index.html";
document.querySelector("nav").innerHTML = links
  .map(([href, label]) => `<a href="${href}"${href === current ? ' aria-current="page"' : ""}>${label}</a>`)
  .join("");
