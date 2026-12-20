// Ready-made starting points. Bracketed text is meant to be replaced.
const it = (title, text = '', value = '', icon = '') => ({ title, text, value, icon });
export const TEMPLATES = [
  { name: 'Lesson', about: 'A complete example on the water cycle', theme: 'fjord', title: 'The water cycle', slides: [
    { layout: 'cover', kicker: 'Earth science', title: 'The water cycle', subtitle: 'How the same water keeps moving between sea, sky and land' },
    { layout: 'statement', title: 'The water in your glass has been rain, ocean and ice many times before.', body: 'Earth gains almost no new water. It moves and changes state, powered by the sun and pulled by gravity.', notes: 'Hold up a glass of water. Ask the class how old they think it is.' },
    { layout: 'steps', title: 'Four stages, repeated without end', items: [it('Evaporation', 'The sun warms surface water until it rises as vapour.'), it('Condensation', 'Vapour cools high in the air and forms the droplets in clouds.'), it('Precipitation', 'Droplets join, grow heavy, and fall as rain, snow or hail.'), it('Collection', 'Water gathers in rivers, lakes, soil and the sea.')], notes: 'Draw the loop on the board while you go through each stage.' },
    { layout: 'stats', title: 'Very little of it is ours to drink', items: [it('Salt water', 'Held in the oceans and salty lakes', '97.5%'), it('Fresh water', 'Everything that is not salty, including ice', '2.5%')], notes: 'Approximate shares of all water on Earth.' },
    { layout: 'chart', title: 'Most fresh water is locked in ice', body: 'Only about one percent sits in rivers, lakes, soil and air, where people and wildlife can reach it easily.', chart: { type: 'donut', unit: '%', labels: ['Glaciers and ice caps', 'Groundwater', 'Surface and other'], series: [{ name: 'Share of fresh water', values: [68.7, 30.1, 1.2] }] }, notes: 'Figures: U.S. Geological Survey.' },
    { layout: 'cards', title: 'What speeds the cycle up or slows it down', items: [it('Temperature', 'Warm air holds more vapour, so evaporation quickens.', '', 'sun'), it('Wind', 'Moving air carries vapour away and makes room for more.', '', 'cloud'), it('Plants', 'Leaves release water to the air through transpiration.', '', 'leaf')] },
    { layout: 'closing', title: 'What would happen if one stage stopped?', body: 'Discuss in pairs, then share one idea.' }] },
  { name: 'Pitch', about: 'For investors and partners', theme: 'graphite', title: 'Company pitch', slides: [
    { layout: 'cover', kicker: '[Company name]', title: '[One sentence that says what you do]', subtitle: '[Who it is for, and why now]' },
    { layout: 'statement', kicker: 'Problem', title: '[The problem your customer feels every week]', body: '[What it costs them today in time, money or stress]' },
    { layout: 'cards', kicker: 'Solution', title: '[How you fix it]', items: [it('[Benefit one]', '[What changes for the customer]', '', 'bolt'), it('[Benefit two]', '[What changes for the customer]', '', 'shield'), it('[Benefit three]', '[What changes for the customer]', '', 'heart')] },
    { layout: 'steps', kicker: 'Product', title: 'How it works', items: [it('[First step]', '[What the customer does]'), it('[Second step]', '[What your product does]'), it('[Third step]', '[The result they get]')] },
    { layout: 'table', kicker: 'Market', title: 'Where we stand', table: { rows: [['', 'Us', '[Alternative A]', '[Alternative B]'], ['[What matters most]', 'Yes', 'No', 'Partly'], ['[Second need]', 'Yes', 'Yes', 'No'], ['[Third need]', 'Yes', 'No', 'No']] } },
    { layout: 'timeline', kicker: 'Plan', title: 'The next twelve months', items: [it('[Milestone]', '[What will be true]', 'Q1'), it('[Milestone]', '[What will be true]', 'Q2'), it('[Milestone]', '[What will be true]', 'Q3'), it('[Milestone]', '[What will be true]', 'Q4')] },
    { layout: 'closing', title: '[What you are asking for]', body: '[Name], [email]' }] },
  { name: 'Report', about: 'Results, findings, next steps', theme: 'viridian', title: 'Project report', slides: [
    { layout: 'cover', kicker: '[Team or department]', title: '[Project] report', subtitle: '[Period covered]' },
    { layout: 'agenda', title: 'What we will cover', items: [it('Results at a glance'), it('What we learned'), it('What changes next')] },
    { layout: 'stats', title: 'Results at a glance', items: [it('[Measure one]', '[Compared with last period]', '00%'), it('[Measure two]', '[Compared with last period]', '00'), it('[Measure three]', '[Compared with last period]', '00')] },
    { layout: 'chart', title: '[The main trend, written as a sentence]', body: '[Explain in one or two lines why it moved. The figures here are examples.]', chart: { type: 'column', unit: '', labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'], series: [{ name: 'Example', values: [12, 15, 14, 19, 23, 27] }] } },
    { layout: 'compare', title: 'Before and after', items: [it('Before', '[How it worked]\n[What it cost]\n[What went wrong]'), it('Now', '[How it works]\n[What it costs]\n[What improved]')] },
    { layout: 'bullets', title: 'What changes next', items: [it('[First action]', '[Owner and date]'), it('[Second action]', '[Owner and date]'), it('[Third action]', '[Owner and date]')] },
    { layout: 'closing', title: 'Questions', body: '[Contact]' }] },
  { name: 'Portfolio', about: 'Show your work with large pictures', theme: 'gallery', title: 'Portfolio', slides: [
    { layout: 'cover', kicker: '[Your discipline]', title: '[Your name]', subtitle: 'Selected work' },
    { layout: 'image', kicker: 'Project one', title: '[Project title]', body: '[Two or three lines about the brief, your role and the result]' },
    { layout: 'quote', body: '[Something a client said about working with you]', subtitle: '[Client name, role]' },
    { layout: 'image', kicker: 'Project two', title: '[Project title]', body: '[Two or three lines about the brief, your role and the result]' },
    { layout: 'cards', title: 'What I do', items: [it('[Service]', '[One line]', '', 'pencil'), it('[Service]', '[One line]', '', 'camera'), it('[Service]', '[One line]', '', 'layers')] },
    { layout: 'closing', title: 'Let us work together', body: '[Email] · [Website]' }] },
];
