import { createClient as b } from "https://esm.sh/@supabase/supabase-js@2";
const p = b(
  "https://povbruxhkzhszkwgopij.supabase.co",
  "sb_publishable_sxl3FjA4AjnSD-dPxNfXNA_AFsc4bn5",
);
let s = "en";
const C = {
    Acura: ["Integra", "Legend", "MDX", "NSX", "RDX", "TL", "TLX"],
    "Alfa Romeo": ["4C", "Giulia", "Giulietta", "Stelvio", "Tonale"],
    "Aston Martin": [
      "DB5",
      "DB9",
      "DB11",
      "DB12",
      "DBS",
      "DBX",
      "Vantage",
      "Vanquish",
    ],
    Audi: [
      "A1",
      "A3",
      "A4",
      "A5",
      "A6",
      "A7",
      "A8",
      "Q3",
      "Q5",
      "Q7",
      "Q8",
      "R8",
      "RS3",
      "RS4",
      "RS5",
      "RS6",
      "RS7",
      "TT",
    ],
    Bentley: [
      "Arnage",
      "Bentayga",
      "Continental GT",
      "Flying Spur",
      "Mulsanne",
    ],
    BMW: [
      "1 Series",
      "2 Series",
      "3 Series",
      "4 Series",
      "5 Series",
      "6 Series",
      "7 Series",
      "8 Series",
      "i3",
      "i4",
      "i5",
      "i7",
      "i8",
      "iX",
      "M2",
      "M3",
      "M4",
      "M5",
      "M8",
      "X1",
      "X3",
      "X4",
      "X5",
      "X6",
      "X7",
      "Z3",
      "Z4",
    ],
    Bugatti: ["Chiron", "Divo", "EB110", "Veyron", "Tourbillon"],
    Cadillac: [
      "ATS",
      "CT4",
      "CT5",
      "CTS",
      "Escalade",
      "Lyriq",
      "XT4",
      "XT5",
      "XT6",
    ],
    Chevrolet: [
      "Bel Air",
      "Blazer",
      "Camaro",
      "Caprice",
      "Corvette",
      "Cruze",
      "Impala",
      "Malibu",
      "Silverado",
      "Suburban",
      "Tahoe",
      "Trailblazer",
    ],
    Chrysler: ["300", "300C", "Crossfire", "Pacifica", "PT Cruiser"],
    Dodge: ["Challenger", "Charger", "Durango", "Viper"],
    Ferrari: [
      "250 GT",
      "296 GTB",
      "308",
      "328",
      "360 Modena",
      "458 Italia",
      "488 GTB",
      "812 Superfast",
      "California",
      "F8 Tributo",
      "F40",
      "F50",
      "LaFerrari",
      "Roma",
      "SF90",
      "Testarossa",
    ],
    Ford: [
      "Bronco",
      "Crown Victoria",
      "Edge",
      "Everest",
      "Expedition",
      "Explorer",
      "F-150",
      "Focus",
      "GT",
      "Mustang",
      "Ranger",
      "Taurus",
    ],
    GMC: ["Acadia", "Canyon", "Hummer EV", "Sierra", "Terrain", "Yukon"],
    Honda: [
      "Accord",
      "Civic",
      "CR-V",
      "CR-X",
      "HR-V",
      "NSX",
      "Odyssey",
      "Pilot",
      "Prelude",
    ],
    Hyundai: [
      "Accent",
      "Azera",
      "Elantra",
      "Ioniq 5",
      "Ioniq 6",
      "Kona",
      "Palisade",
      "Santa Fe",
      "Sonata",
      "Tucson",
      "Veloster",
    ],
    Infiniti: ["FX", "G", "Q50", "Q60", "QX50", "QX60", "QX70", "QX80"],
    Jaguar: ["E-Pace", "F-Pace", "F-Type", "I-Pace", "XE", "XF", "XJ", "XK"],
    Jeep: [
      "Cherokee",
      "Commander",
      "Compass",
      "Gladiator",
      "Grand Cherokee",
      "Wrangler",
    ],
    Kia: [
      "Carnival",
      "EV6",
      "EV9",
      "K5",
      "Optima",
      "Sorento",
      "Sportage",
      "Stinger",
      "Telluride",
    ],
    Lamborghini: [
      "Aventador",
      "Countach",
      "Diablo",
      "Gallardo",
      "Huracán",
      "Murciélago",
      "Revuelto",
      "Urus",
    ],
    "Land Rover": [
      "Defender",
      "Discovery",
      "Freelander",
      "Range Rover",
      "Range Rover Evoque",
      "Range Rover Sport",
      "Velar",
    ],
    Lexus: [
      "ES",
      "GS",
      "GX",
      "IS",
      "LC",
      "LFA",
      "LS",
      "LX",
      "NX",
      "RC",
      "RX",
      "SC",
    ],
    Maserati: [
      "Ghibli",
      "GranCabrio",
      "GranTurismo",
      "Grecale",
      "Levante",
      "MC20",
      "Quattroporte",
    ],
    Mazda: [
      "2",
      "3",
      "6",
      "CX-3",
      "CX-5",
      "CX-9",
      "CX-30",
      "MX-5",
      "RX-7",
      "RX-8",
    ],
    McLaren: [
      "540C",
      "570S",
      "600LT",
      "650S",
      "720S",
      "750S",
      "765LT",
      "Artura",
      "GT",
      "P1",
      "Senna",
    ],
    "Mercedes-Benz": [
      "A-Class",
      "AMG GT",
      "C-Class",
      "CLA",
      "CLE",
      "CLK",
      "CLS",
      "E-Class",
      "G-Class",
      "GLA",
      "GLB",
      "GLC",
      "GLE",
      "GLS",
      "S-Class",
      "SL",
      "V-Class",
    ],
    Mitsubishi: [
      "3000GT",
      "Eclipse",
      "Lancer",
      "L200",
      "Montero / Pajero",
      "Outlander",
      "Pajero Sport",
      "ASX",
    ],
    Nissan: [
      "350Z",
      "370Z",
      "Altima",
      "Armada",
      "GT-R",
      "Maxima",
      "Murano",
      "Patrol",
      "Pathfinder",
      "Silvia",
      "Skyline",
      "Sunny",
      "X-Trail",
      "Z",
    ],
    Porsche: [
      "718 Boxster",
      "718 Cayman",
      "911",
      "918 Spyder",
      "924",
      "928",
      "944",
      "968",
      "Carrera GT",
      "Cayenne",
      "Macan",
      "Panamera",
      "Taycan",
    ],
    "Rolls-Royce": [
      "Cullinan",
      "Dawn",
      "Ghost",
      "Phantom",
      "Spectre",
      "Wraith",
    ],
    Subaru: [
      "BRZ",
      "Forester",
      "Impreza",
      "Legacy",
      "Outback",
      "WRX",
      "WRX STI",
    ],
    Suzuki: ["Jimny", "Swift", "Vitara"],
    Tesla: [
      "Model 3",
      "Model S",
      "Model X",
      "Model Y",
      "Cybertruck",
      "Roadster",
    ],
    Toyota: [
      "4Runner",
      "86 / GR86",
      "Camry",
      "Corolla",
      "Crown",
      "FJ Cruiser",
      "Fortuner",
      "GR Supra",
      "GR Yaris",
      "Highlander",
      "Hilux",
      "Land Cruiser",
      "Land Cruiser Prado",
      "Prius",
      "RAV4",
      "Sequoia",
      "Tacoma",
      "Tundra",
      "Yaris",
    ],
    Volkswagen: [
      "Amarok",
      "Arteon",
      "Beetle",
      "Golf",
      "ID.4",
      "Jetta",
      "Passat",
      "Polo",
      "Tiguan",
      "Touareg",
    ],
    Volvo: [
      "C30",
      "S60",
      "S80",
      "S90",
      "V40",
      "V60",
      "V90",
      "XC40",
      "XC60",
      "XC90",
    ],
    BYD: ["Atto 3", "Dolphin", "Han", "Seal", "Tang"],
    Chery: ["Arrizo 5", "Tiggo 4", "Tiggo 7", "Tiggo 8"],
    Geely: ["Coolray", "Emgrand", "Monjaro", "Okavango", "Starray"],
    Jetour: ["Dashing", "T1", "T2", "X70", "X90"],
    "Li Auto": ["L6", "L7", "L8", "L9"],
    Lucid: ["Air", "Gravity"],
    MG: ["3", "4", "5", "6", "ZS", "HS", "RX8"],
    Rivian: ["R1S", "R1T"],
    Tank: ["300", "500", "700"],
    Zeekr: ["001", "007", "009", "X"],
    Genesis: ["G70", "G80", "G90", "GV60", "GV70", "GV80"],
    Haval: ["H6", "Jolion", "Dargo"],
    Hongqi: ["H5", "H9", "HS5", "E-HS9"],
    Omoda: ["C5", "E5"],
    JAC: ["J7", "JS4", "T8"],
    BAIC: ["BJ40", "X7"],
    Abarth: ["595", "695", "124 Spider"],
    Datsun: ["240Z", "280ZX", "510"],
    Holden: ["Commodore", "Monaro"],
    Hummer: ["H1", "H2", "H3"],
    Pontiac: ["Firebird", "GTO", "Trans Am"],
    Polestar: ["1", "2", "3", "4"],
    Cupra: ["Ateca", "Born", "Formentor", "Leon"],
    Smart: ["#1", "#3", "Fortwo"],
    Morgan: ["3 Wheeler", "Plus Four", "Plus Six"],
    INEOS: ["Grenadier"],
    Mahindra: ["Scorpio", "Thar", "XUV700"],
    VinFast: ["VF 6", "VF 7", "VF 8", "VF 9"],
    Foton: ["Tunland", "View"],
    Proton: ["Satria", "Saga", "X70"],
    TVR: ["Griffith", "Tuscan"],
    Lada: ["Niva", "Vesta"],
  },
  d = document.getElementById("make"),
  y = document.getElementById("model");
Object.keys(C)
  .sort()
  .forEach((t) => {
    const n = document.createElement("option");
    ((n.value = t), (n.textContent = t), d.append(n));
  });
d.addEventListener("change", () => {
  ((y.innerHTML =
    '<option value="">' +
    (s === "ar" ? "اختر الموديل" : "Select model") +
    "</option>"),
    C[d.value].forEach((t) => {
      const n = document.createElement("option");
      ((n.value = t), (n.textContent = t), y.append(n));
    }),
    (y.disabled = !d.value));
});
const L = document.getElementById("lang");
function P(t) {
  ((s = t),
    (document.documentElement.lang = t),
    (document.documentElement.dir = t === "ar" ? "rtl" : "ltr"),
    document
      .querySelectorAll("[data-en]")
      .forEach(
        (e) => (e.innerHTML = e.dataset[t] || e.dataset.en || e.innerHTML),
      ),
    document
      .querySelectorAll("[data-en-placeholder]")
      .forEach(
        (e) =>
          (e.placeholder =
            e.dataset[t + "Placeholder"] || e.dataset.enPlaceholder),
      ),
    (L.textContent = t === "en" ? "العربية" : "English"));
  const n = document.querySelector("#make option:first-child"),
    i = document.querySelector("#model option:first-child");
  (n &&
    (n.textContent =
      t === "ar" ? "اختر الشركة المصنعة" : "Select manufacturer"),
    i && (i.textContent = t === "ar" ? "اختر الموديل" : "Select model"));
}
L.onclick = () => P(s === "en" ? "ar" : "en");
P("en");
document.querySelectorAll(".tab").forEach(
  (t) =>
    (t.onclick = () => {
      (document
        .querySelectorAll(".tab")
        .forEach((i) => i.classList.remove("active")),
        t.classList.add("active"));
      const n = t.dataset.type;
      ((document.getElementById("type").value = n),
        document.querySelectorAll(".car").forEach((i) => {
          i.classList.toggle("hide", n !== "car");
          const e = i.querySelector("input,select");
          e &&
            (e.required =
              n === "car" &&
              ([
                "category",
                "make",
                "vehicle",
                "year",
                "colour",
                "origin",
              ].includes(e.name) ||
                e.id === "carPhotos"));
        }),
        document.querySelectorAll(".vendor").forEach((i) => {
          i.classList.toggle("hide", n !== "vendor");
          const e = i.querySelector("input,select");
          e &&
            (e.required =
              n === "vendor" &&
              (e.name === "business" ||
                e.name === "businessType" ||
                e.id === "license" ||
                e.id === "vendorPhotos"));
        }));
    }),
);
const u = document.getElementById("form");
u.onsubmit = async (t) => {
  t.preventDefault();
  const n = u.querySelector('[type="submit"]'),
    i = document.getElementById("msg"),
    e = Object.fromEntries(new FormData(u).entries()),
    r = e.type === "car";
  ((n.disabled = !0),
    (i.textContent = s === "ar" ? "جارٍ إرسال الطلب..." : "Sending..."));
  try {
    const o = document.getElementById(r ? "carPhotos" : "vendorPhotos"),
      l = Array.from(o.files || []);
    if (l.length < 1)
      throw Error(
        s === "ar"
          ? "يرجى رفع صورة واحدة على الأقل."
          : "Please upload at least one photo.",
      );
    if (l.length > 5)
      throw Error(
        s === "ar" ? "الحد الأقصى 5 صور." : "You can upload up to 5 photos.",
      );
    for (const a of l) {
      if (!["image/jpeg", "image/png"].includes(a.type))
        throw Error(
          s === "ar"
            ? "الصور يجب أن تكون JPG أو PNG."
            : "Photos must be JPG or PNG.",
        );
      if (a.size > 10485760)
        throw Error(
          s === "ar"
            ? "حجم كل صورة يجب ألا يتجاوز 10MB."
            : "Each photo must be 10MB or less.",
        );
    }
    const m = [];
    for (const a of l) {
      const c = a.type === "image/png" ? "png" : "jpg",
        T = r ? "car-photos" : "vendor-photos",
        h = "vendor-licenses/" + T + "/" + crypto.randomUUID() + "." + c,
        { error: S } = await p.storage
          .from("vendor-licenses")
          .upload(h, a, { contentType: a.type });
      if (S) throw S;
      m.push(h);
    }
    let f = null;
    if (!r) {
      const a = document.getElementById("license").files[0];
      if (!a)
        throw Error(
          s === "ar"
            ? "يرجى إرفاق الرخصة التجارية."
            : "Please attach the commercial licence.",
        );
      if (
        a.size > 10485760 ||
        !["application/pdf", "image/jpeg", "image/png"].includes(a.type)
      )
        throw Error("Use PDF/JPG/PNG up to 10MB.");
      f =
        "vendor-licenses/" +
        crypto.randomUUID() +
        "-" +
        a.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const { error: c } = await p.storage
        .from("vendor-licenses")
        .upload(f, a, { contentType: a.type });
      if (c) throw c;
    }
    const v = r
        ? {
            category: e.category,
            make_model: e.make + " " + e.vehicle,
            model_year: Number(e.year),
            color: e.colour,
            vehicle_origin: e.origin,
            applicant_name: e.name,
            email: e.email,
            phone: e.phone,
            notes: e.notes,
            photo_storage_paths: m,
            terms_accepted: !0,
            terms_accepted_at: new Date().toISOString(),
          }
        : {
            business_name: e.business,
            business_type: e.businessType,
            applicant_name: e.name,
            email: e.email,
            phone: e.phone,
            description: e.notes,
            license_storage_path: f,
            photo_storage_paths: m,
            terms_accepted: !0,
            terms_accepted_at: new Date().toISOString(),
          },
      { error: g } = await p
        .from(r ? "car_applications" : "vendor_applications")
        .insert(v);
    if (g) throw g;
    ((i.textContent =
      s === "ar"
        ? "تم استلام طلبك بنجاح، وسيتم التواصل معك بعد المراجعة."
        : "Application received. We will contact you after review."),
      u.reset());
  } catch (o) {
    (console.error(o),
      (i.textContent =
        s === "ar"
          ? "تعذر إرسال الطلب: " + o.message
          : "Could not submit: " + o.message));
  } finally {
    n.disabled = !1;
  }
};
