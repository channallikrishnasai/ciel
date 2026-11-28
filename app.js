const pieces = [
  { name: 'Céleste', blurb: 'Jacquard bomber in soft sky blue. Explore the jacket.', price: 480 },
  { name: 'Brume', blurb: 'Light mist-grey shirt jacket, relaxed fit.', price: 390 },
  { name: 'Lin', blurb: 'Washed linen overshirt in warm ecru.', price: 320 },
  { name: 'Aube', blurb: 'Pale dawn-pink knit with a soft collar.', price: 290 },
];

const garment = document.getElementById('garment');
const title = document.getElementById('title');
const blurb = document.getElementById('blurb');
const bagCount = document.querySelector('#bag span');
let index = 0;
let bag = 0;

function show(i) {
  index = (i + pieces.length) % pieces.length;
  const p = pieces[index];
  garment.classList.add('swap');
  setTimeout(() => {
    title.textContent = p.name;
    blurb.textContent = `${p.blurb} · $${p.price}`;
    garment.classList.remove('swap');
  }, 250);
}

document.getElementById('prev').addEventListener('click', () => show(index - 1));
document.getElementById('next').addEventListener('click', () => show(index + 1));
document.getElementById('add').addEventListener('click', () => {
  bag += 1;
  bagCount.textContent = bag;
});
document.addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft') show(index - 1);
  if (e.key === 'ArrowRight') show(index + 1);
});

show(0);
