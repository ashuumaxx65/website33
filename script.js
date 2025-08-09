const games = [
  { title: "Dragon V/S Tiger", tag: "HOT", img: "images/Dragon.jpg" },
  { title: "Chicken Road Cross", tag: "NEW", img: "images/chicken-road.jpeg" },
  { title: "Roulette", tag: "HOT", img: "images/RLT.jpg" },
  { title: "Rock Paper Scissors", tag: "HOT", img: "images/rock.jpg" },
  { title: "Marble Race", tag: "POPULAR", img: "images/marble.jpg" },
  { title: "Teenpatti Joker", tag: "POPULAR", img: "images/teen.jpg" },
  { title: "Wheel Spin", tag: "NEW", img: "images/lucky.jpg" },
  { title: "Aviator", tag: "TRENDING", img: "images/avitor.jpeg" },
];

const grid = document.getElementById("gameGrid");

games.forEach(g => {
  const card = document.createElement("div");
  card.className = "card";
  card.style.backgroundImage = `url(${g.img})`;
  card.style.backgroundSize = "cover";
  card.style.backgroundPosition = "center";
  card.innerHTML = `<div class="overlay">
                      <div class="title">${g.title}</div>
                      <div class="sub">${g.tag}</div>
                    </div>`;
  card.addEventListener("click", () => alert(`Opening: ${g.title}`));
  grid.appendChild(card);
});

document.querySelectorAll(".tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
    tab.classList.add("active");
  });
});
// When Aviator Card is Clicked
document.querySelector("#aviator-card").addEventListener("click", () => {
  document.querySelector("#aviator-game").style.display = "block";
  document.querySelector("#status").innerText = "";
  document.querySelector("#multiplier").innerText = "x1.00";
});

// Game Logic
function startAviator() {
  let multiplier = 1.00;
  const plane = document.querySelector("#plane");
  const multiplierEl = document.querySelector("#multiplier");
  const statusEl = document.querySelector("#status");

  statusEl.innerText = "Flying...";
  let flyTime = Math.random() * 5 + 2; // random crash time (2-7s)
  let elapsed = 0;

  const interval = setInterval(() => {
    multiplier += 0.05 + Math.random() * 0.1;
    multiplierEl.innerText = `x${multiplier.toFixed(2)}`;
    plane.style.transform = `translateX(${elapsed * 50}px)`; // move plane
    elapsed += 0.1;

    if (elapsed >= flyTime) {
      clearInterval(interval);
      statusEl.innerText = "💥 Plane Crashed!";
      plane.style.transform = "translateX(0px)";
    }
  }, 100);
}

