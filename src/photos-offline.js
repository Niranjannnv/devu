// Copies of the photos for when index.html is opened from disk instead of a web server.
import p1 from "./photos/1.jpg";
import p2 from "./photos/2.jpg";
import p3 from "./photos/3.jpg";
import p4 from "./photos/4.jpg";
import p5 from "./photos/5.jpg";
import p6 from "./photos/6.jpg";
import p7 from "./photos/7.jpg";
import p8 from "./photos/8.jpg";
import p9 from "./photos/9.jpg";
import p10 from "./photos/10.jpg";
import p11 from "./photos/11.jpg";
import p12 from "./photos/12.jpg";
import p13 from "./photos/13.jpg";

window.PHOTOS = Object.fromEntries(
  [p1, p2, p3, p4, p5, p6, p7, p8, p9, p10, p11, p12, p13].map((data, i) => [`photos/${i + 1}.jpg`, data]),
);
