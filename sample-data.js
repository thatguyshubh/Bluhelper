// 100% Original Synthetic 6-Question Deck
const SAMPLE_DECK = [
  {
    id: 'SYN-001',
    program: 'Synthetic',
    domain: 'Geometry & Trigonometry',
    skill: 'Right triangles & Pythagorean theorem',
    difficulty: 'Medium',
    type: 'MCQ',
    prompt: 'In the right triangle shown below, angle $C$ is a right angle ($90^\circ$). Side $AC$ has length $6\text{ cm}$ and side $BC$ has length $8\text{ cm}$. What is the length of hypotenuse $AB$?',
    visualHtml: `
      <svg viewBox="0 0 280 165" class="w-64 h-auto rounded-lg bg-[#0d0f12] border border-[#232830] p-2" xmlns="http://www.w3.org/2000/svg">
        <polygon points="56,132 216,132 56,30" fill="#14171c" stroke="#22c55e" stroke-width="2.5"/>
        <rect x="56" y="116" width="16" height="16" fill="none" stroke="#94a3b8" stroke-width="1.5"/>
        <text x="38" y="137" fill="#f1f5f9" font-size="13" font-weight="bold">C</text>
        <text x="38" y="34" fill="#f1f5f9" font-size="13" font-weight="bold">A</text>
        <text x="224" y="137" fill="#f1f5f9" font-size="13" font-weight="bold">B</text>
        <text x="12" y="84" fill="#cbd5e1" font-size="12">6 cm</text>
        <text x="120" y="152" fill="#cbd5e1" font-size="12">8 cm</text>
        <text x="142" y="72" fill="#22c55e" font-size="12" font-weight="bold">AB = ?</text>
      </svg>
    `,
    choices: { A: '9 cm', B: '10 cm', C: '12 cm', D: '14 cm' },
    answer: 'B',
    rationale: 'By the Pythagorean theorem, $AB^2 = AC^2 + BC^2 = 6^2 + 8^2 = 36 + 64 = 100$. Taking the positive square root yields $AB = 10\text{ cm}$.',
    source: 'Bluhelper 2.0 original synthetic question (not official SAT).'
  },
  {
    id: 'SYN-002',
    program: 'Synthetic',
    domain: 'Algebra',
    skill: 'Linear equations in one variable',
    difficulty: 'Easy',
    type: 'SPR',
    prompt: 'If $4x - 7 = 25$, what is the value of $2x + 3$?',
    choices: {},
    answer: '19',
    rationale: 'Add $7$ to both sides to get $4x = 32$, so $x = 8$. Substituting $x = 8$ into $2x + 3$ yields $2(8) + 3 = 19$.',
    source: 'Bluhelper 2.0 original synthetic question (not official SAT).'
  },
  {
    id: 'SYN-003',
    program: 'Synthetic',
    domain: 'Algebra',
    skill: 'Slope of a linear function',
    difficulty: 'Medium',
    type: 'MCQ',
    prompt: 'The diagram below shows a line passing through points $(0, 2)$ and $(4, 10)$ on a coordinate grid. What is the slope of this line?',
    visualHtml: `
      <svg viewBox="0 0 260 175" class="w-64 h-auto rounded-lg bg-[#0d0f12] border border-[#232830] p-2" xmlns="http://www.w3.org/2000/svg">
        <g stroke="#232830" stroke-width="1">
          <line x1="40" y1="20" x2="40" y2="145"/><line x1="80" y1="20" x2="80" y2="145"/>
          <line x1="120" y1="20" x2="120" y2="145"/><line x1="160" y1="20" x2="160" y2="145"/>
          <line x1="200" y1="20" x2="200" y2="145"/>
          <line x1="40" y1="20" x2="210" y2="20"/><line x1="40" y1="50" x2="210" y2="50"/>
          <line x1="40" y1="80" x2="210" y2="80"/><line x1="40" y1="110" x2="210" y2="110"/>
          <line x1="40" y1="145" x2="210" y2="145"/>
        </g>
        <line x1="40" y1="145" x2="220" y2="145" stroke="#64748b" stroke-width="2"/>
        <line x1="40" y1="145" x2="40" y2="15" stroke="#64748b" stroke-width="2"/>
        <line x1="40" y1="120" x2="200" y2="30" stroke="#22c55e" stroke-width="2.5"/>
        <circle cx="40" cy="120" r="4.5" fill="#22c55e"/>
        <circle cx="200" cy="30" r="4.5" fill="#22c55e"/>
        <text x="48" y="118" fill="#f1f5f9" font-size="11">(0, 2)</text>
        <text x="162" y="23" fill="#f1f5f9" font-size="11">(4, 10)</text>
      </svg>
    `,
    choices: { A: '1', B: '2', C: '3', D: '4' },
    answer: 'B',
    rationale: 'Using the slope formula $m = \frac{y_2 - y_1}{x_2 - x_1} = \frac{10 - 2}{4 - 0} = \frac{8}{4} = 2$.',
    source: 'Bluhelper 2.0 original synthetic question (not official SAT).'
  },
  {
    id: 'SYN-004',
    program: 'Synthetic',
    domain: 'Problem-Solving & Data',
    skill: 'One-variable data & median',
    difficulty: 'Easy',
    type: 'MCQ',
    prompt: 'The table shows the number of books read by students in a weekend reading club. What is the median number of books read?',
    visualHtml: `
      <div class="w-full max-w-xs overflow-hidden rounded-lg border border-[#232830]">
        <table class="w-full text-sm text-center">
          <thead class="bg-[#0d0f12] text-slate-300 border-b border-[#232830]">
            <tr><th class="py-2 px-3">Books Read</th><th class="py-2 px-3">Students</th></tr>
          </thead>
          <tbody class="divide-y divide-[#232830] text-slate-200">
            <tr><td class="py-2 px-3 font-mono">1</td><td class="py-2 px-3 font-mono">2</td></tr>
            <tr><td class="py-2 px-3 font-mono">2</td><td class="py-2 px-3 font-mono">4</td></tr>
            <tr><td class="py-2 px-3 font-mono">3</td><td class="py-2 px-3 font-mono">5</td></tr>
            <tr><td class="py-2 px-3 font-mono">4</td><td class="py-2 px-3 font-mono">2</td></tr>
          </tbody>
        </table>
      </div>
    `,
    choices: { A: '1', B: '2', C: '3', D: '4' },
    answer: 'C',
    rationale: 'There are $2 + 4 + 5 + 2 = 13$ students in total. The median is the 7th value when ordered, which lies in the row for $3$ books.',
    source: 'Bluhelper 2.0 original synthetic question (not official SAT).'
  },
  {
    id: 'SYN-005',
    program: 'Synthetic',
    domain: 'Reading & Writing',
    skill: 'Central Ideas and Details',
    difficulty: 'Medium',
    type: 'MCQ',
    prompt: 'Urban rooftop gardens can lower building cooling costs during peak summer months by shading roofs and releasing moisture through transpiration. However, structural engineers note that older buildings often require reinforcement before supporting the weight of wet soil and mature plants. Therefore, city planners evaluating rooftop garden proposals must weigh energy savings against retrofit costs.\n\nWhich choice best states the main idea of the text?',
    visualHtml: '',
    choices: {
      A: 'Rooftop gardens eliminate the need for air conditioning in all cities.',
      B: 'Older buildings should be demolished rather than retrofitted for gardens.',
      C: 'Rooftop gardens offer cooling benefits, but planners must consider structural costs.',
      D: 'Transpiration is only effective in rural agricultural areas.'
    },
    answer: 'C',
    rationale: 'The passage balances the energy/cooling benefits of rooftop gardens against the practical cost of reinforcing older buildings.',
    source: 'Bluhelper 2.0 original synthetic question (not official SAT).'
  },
  {
    id: 'SYN-006',
    program: 'Synthetic',
    domain: 'Problem-Solving & Data',
    skill: 'Percentages',
    difficulty: 'Hard',
    type: 'SPR',
    prompt: 'A rechargeable battery starts at $80\%$ capacity. During a 2-hour test, its capacity drops by $25\%$ of its starting value. What is the battery\'s final capacity percentage?',
    visualHtml: '',
    choices: {},
    answer: '60',
    rationale: 'First calculate $25\%$ of $80$, which is $0.25 \times 80 = 20$. Subtracting $20$ from $80$ leaves a final capacity of $60\%$.',
    source: 'Bluhelper 2.0 original synthetic question (not official SAT).'
  }
];
