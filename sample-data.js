// 100% Original Synthetic 6-Question Deck
const SAMPLE_DECK = [
  {
    id: "SYN-001",
    domain: "Geometry",
    type: "mcq",
    category: "diagram",
    prompt: "In the right triangle shown below, angle C is a right angle (90°). Side AC has length 6 cm and side BC has length 8 cm. What is the length of hypotenuse AB?",
    visualSvg: `<svg viewBox="0 0 260 150" width="260" height="150" xmlns="http://www.w3.org/2000/svg">
      <polygon points="50,120 200,120 50,25" fill="#eff6ff" stroke="#1e293b" stroke-width="2.5"/>
      <rect x="50" y="106" width="14" height="14" fill="none" stroke="#1e293b" stroke-width="1.5"/>
      <text x="34" y="125" font-size="13" font-weight="bold">C</text>
      <text x="34" y="28" font-size="13" font-weight="bold">A</text>
      <text x="206" y="125" font-size="13" font-weight="bold">B</text>
      <text x="12" y="76" font-size="12">6 cm</text>
      <text x="115" y="138" font-size="12">8 cm</text>
      <text x="130" y="65" font-size="12" fill="#1d4ed8" font-weight="bold">AB = ?</text>
    </svg>`,
    choices: { A: "9 cm", B: "10 cm", C: "12 cm", D: "14 cm" },
    answer: "B",
    rationale: "By the Pythagorean theorem, AB² = 6² + 8² = 36 + 64 = 100, so AB = 10 cm."
  },
  {
    id: "SYN-002",
    domain: "Algebra",
    type: "spr",
    category: "text",
    prompt: "If 4x − 7 = 25, what is the value of 2x + 3?",
    answer: "19",
    rationale: "Add 7 to both sides: 4x = 32, so x = 8. Then 2(8) + 3 = 19."
  },
  {
    id: "SYN-003",
    domain: "Functions",
    type: "mcq",
    category: "diagram",
    prompt: "The diagram below shows a line passing through points (0, 2) and (4, 10) on a coordinate grid. What is the slope of this line?",
    visualSvg: `<svg viewBox="0 0 240 160" width="240" height="160" xmlns="http://www.w3.org/2000/svg">
      <g stroke="#e2e8f0" stroke-width="1">
        <line x1="40" y1="20" x2="40" y2="140"/><line x1="80" y1="20" x2="80" y2="140"/>
        <line x1="120" y1="20" x2="120" y2="140"/><line x1="160" y1="20" x2="160" y2="140"/>
        <line x1="200" y1="20" x2="200" y2="140"/>
        <line x1="40" y1="20" x2="200" y2="20"/><line x1="40" y1="50" x2="200" y2="50"/>
        <line x1="40" y1="80" x2="200" y2="80"/><line x1="40" y1="110" x2="200" y2="110"/>
        <line x1="40" y1="140" x2="200" y2="140"/>
      </g>
      <line x1="40" y1="140" x2="205" y2="140" stroke="#0f172a" stroke-width="2"/>
      <line x1="40" y1="140" x2="40" y2="15" stroke="#0f172a" stroke-width="2"/>
      <line x1="40" y1="116" x2="180" y2="30" stroke="#1d4ed8" stroke-width="2.5"/>
      <circle cx="40" cy="116" r="4" fill="#1d4ed8"/>
      <circle cx="180" cy="30" r="4" fill="#1d4ed8"/>
      <text x="46" y="114" font-size="11">(0, 2)</text>
      <text x="150" y="24" font-size="11">(4, 10)</text>
    </svg>`,
    choices: { A: "1", B: "2", C: "3", D: "4" },
    answer: "B",
    rationale: "Slope m = (10 − 2) / (4 − 0) = 8 / 4 = 2."
  },
  {
    id: "SYN-004",
    domain: "Data Analysis",
    type: "mcq",
    category: "table",
    prompt: "The table shows the number of books read by students in a weekend reading club. What is the median number of books read?",
    visualTable: `<table>
      <thead><tr><th>Books Read</th><th>Number of Students</th></tr></thead>
      <tbody>
        <tr><td>1</td><td>2</td></tr>
        <tr><td>2</td><td>4</td></tr>
        <tr><td>3</td><td>5</td></tr>
        <tr><td>4</td><td>2</td></tr>
      </tbody>
    </table>`,
    choices: { A: "1", B: "2", C: "3", D: "4" },
    answer: "C",
    rationale: "Total students = 2 + 4 + 5 + 2 = 13. The median is the 7th value, which lies in the '3 books' row."
  },
  {
    id: "SYN-005",
    domain: "Reading & Writing",
    type: "mcq",
    category: "text",
    prompt: "Urban rooftop gardens can lower building cooling costs during peak summer months by shading roofs and releasing moisture through transpiration. However, structural engineers note that older buildings often require reinforcement before supporting the weight of wet soil and mature plants. Therefore, city planners evaluating rooftop garden proposals must weigh energy savings against retrofit costs. Which choice best states the main idea of the text?",
    choices: {
      A: "Rooftop gardens eliminate the need for air conditioning in all cities.",
      B: "Older buildings should be demolished rather than retrofitted for gardens.",
      C: "Rooftop gardens offer cooling benefits, but planners must consider structural costs.",
      D: "Transpiration is only effective in rural agricultural areas."
    },
    answer: "C",
    rationale: "The passage balances the cooling benefit against the practical cost of structural reinforcement."
  },
  {
    id: "SYN-006",
    domain: "Problem Solving",
    type: "spr",
    category: "text",
    prompt: "A rechargeable battery starts at 80% capacity. During a 2-hour test, its capacity drops by 25% of its starting value. What is the battery's final capacity percentage?",
    answer: "60",
    rationale: "25% of 80 is 20. Subtracting 20 from 80 leaves a final capacity of 60%."
  }
];
