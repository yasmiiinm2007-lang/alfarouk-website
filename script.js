// 1) ظل للهيدر لما ننزل في الصفحة
const header = document.getElementById("header");

window.addEventListener("scroll", function () {
  header.classList.toggle("shadow-on", window.scrollY > 10);
});

// 2) السيكشن يظهر بحركة لما نوصله
const observer = new IntersectionObserver(function (items) {
  items.forEach(function (item) {
    if (item.isIntersecting) {
      item.target.classList.add("show");
    }
  });
}, { threshold: 0.15 });

document.querySelectorAll(".reveal").forEach(function (element) {
  observer.observe(element);
});

// 3) تلوين اللينك بتاع السيكشن اللي إحنا فيه
const sections = document.querySelectorAll("section");
const links = document.querySelectorAll("nav a");

window.addEventListener("scroll", function () {
  let current = "home";

  sections.forEach(function (section) {
    if (window.scrollY >= section.offsetTop - 200) {
      current = section.id;
    }
  });

  // لو وصلنا آخر الصفحة نختار Contact
  if (window.innerHeight + window.scrollY >= document.body.offsetHeight - 5) {
    current = "contact";
  }

  links.forEach(function (link) {
    link.classList.toggle("active", link.getAttribute("href") === "#" + current);
  });
});

// 4) خطوات المناقصة تنور ورا بعض
const steps = document.querySelectorAll(".step");
let index = 0;

setInterval(function () {
  steps.forEach(function (step) {
    step.classList.remove("current");
  });
  steps[index].classList.add("current");
  index = (index + 1) % steps.length;
}, 1000);

// 5) رسالة شكر بعد إرسال الفورم
const form = document.getElementById("contactForm");
const successMessage = document.getElementById("successMessage");

form.addEventListener("submit", function (event) {
  event.preventDefault(); // منع الصفحة من إنها تعمل ريلود
  successMessage.classList.remove("d-none");
  form.reset();
});
