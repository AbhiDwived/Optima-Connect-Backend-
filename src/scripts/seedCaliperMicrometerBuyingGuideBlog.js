'use strict';

const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const uri = process.env.DATABASE_URL;
if (!uri) {
  console.error('DATABASE_URL is not set in .env');
  process.exit(1);
}

const GUIDE_SLUG = 'vernier-caliper-micrometer-precision-measuring-buying-guide-india';

const GUIDE_DATA = {
  title: 'Vernier Caliper & Micrometer Buying Guide India 2026',
  slug: GUIDE_SLUG,
  // "Vernier Caliper" slugifies to "vernier-caliper" → drives Recommended Equipment block
  category: 'Vernier Caliper',
  author: 'Optima Connect Technical Team',
  status: 'published',
  excerpt:
    'Vernier caliper & micrometer buying guide for India 2026. Digital vs dial vs manual, least count, accuracy & best Insize picks. Calipers from ₹1,042 + GST.',
  metaTitle: 'Vernier Caliper & Micrometer Price India 2026 – Guide',
  metaDescription:
    'Vernier caliper & micrometer buying guide for India 2026. Digital vs dial vs manual, least count, accuracy & best Insize picks. Calipers from ₹1,042 + GST.',
  featuredImage:
    'https://d1byysqtn3kc9d.cloudfront.net/blog/vernier-caliper-micrometer-precision-measuring-buying-guide-india-b5a71e3c.webp',
  tags: [
    'vernier caliper',
    'micrometer',
    'vernier caliper price India',
    'digital vernier caliper',
    'dial caliper',
    'outside micrometer',
    'point micrometer',
    'least count',
    'precision measuring instruments',
    'Insize caliper',
    'Insize micrometer',
    'metrology tools India',
    'caliper vs micrometer',
    'buying guide India 2026'
  ],
  faqList: [
    {
      question: 'What is the price of a vernier caliper in India?',
      answer:
        'Digital vernier calipers on Optima Connect start from around ₹1,042 + GST for the Insize 1139-150 and go up to ₹3,487 + GST for the Insize 1311-150A dial caliper, with GST invoice. A popular Insize 1103-150 digital caliper (Absolute System) costs ₹2,641 + GST.'
    },
    {
      question: 'What is the difference between a vernier caliper and a micrometer?',
      answer:
        'A vernier caliper measures outside, inside, depth and step dimensions in a single tool, with 0.01–0.02 mm resolution. A micrometer measures a single dimension type (usually outside) in a narrow 25 mm band, but with far higher precision — typically 0.001 mm (1 micron). Use a caliper for everyday work and a micrometer when the tolerance is too tight for a caliper.'
    },
    {
      question: 'What is the least count of a vernier caliper and micrometer?',
      answer:
        'A manual vernier caliper has a least count of 0.02 mm, a digital caliper 0.01 mm, and a standard micrometer 0.001 mm (1 micron). Your least count should always be finer than the tolerance you need to hold on the part.'
    },
    {
      question: 'Which is better, a digital or dial vernier caliper?',
      answer:
        'A digital caliper is fastest to read, offers 0.01 mm resolution and mm/inch switching, but needs a battery. A dial caliper is battery-free and robust on the shop floor. Choose digital for office or inspection use, dial for continuous production or coolant-rich environments.'
    },
    {
      question: 'Which is the best vernier caliper and micrometer brand in India?',
      answer:
        'Insize and Mitutoyo are the most trusted metrology brands available in India. Optima Connect stocks the full Insize range with GST invoice, same-day dispatch and warranty. The Insize 1103-150 digital caliper (₹2,641 + GST) is a popular all-round pick, and the Insize 3230-25A point micrometer (₹5,050 + GST) is a specialist favourite.'
    }
  ],
  content: `
<p>A vernier caliper and a micrometer are the two instruments every workshop, QC lab, machine shop and toolroom in India relies on for precise dimensional measurement. A caliper is your everyday all-rounder — outside, inside, depth and step measurements in one tool — while a micrometer delivers far higher precision for critical dimensions. This guide explains the difference, what &ldquo;least count&rdquo; and accuracy really mean, and which models give the best value. On Optima Connect, <a href="/category/vernier-caliper">vernier calipers</a> start from ₹1,042 + GST and <a href="/category/precision-micrometer">micrometers</a> from ₹1,107 + GST, with GST invoice and pan-India delivery.</p>
<table>
<tbody>
<tr>
<td>
<p><strong>Short answer:</strong> Reach for a caliper for everyday 0.01–0.02 mm work — it measures outside, inside, depth and step in one tool. Switch to a micrometer when you need 0.001 mm precision on a critical dimension. The <a href="/product/insize-1103-150-digital-calipersabsolute-system">Insize 1103-150 digital caliper</a> (₹2,641 + GST) is the best all-round pick; the <a href="/product/insize-point-micrometer-3230-25a-0-25mm">Insize 3230-25A point micrometer</a> (₹5,050 + GST) for specialist close-tolerance work.</p>
</td>
</tr>
</tbody>
</table>
<div class="mce-toc">
<h2>In this guide</h2>
<ul>
<li><a href="#difference">1. Vernier caliper vs micrometer: what&rsquo;s the difference?</a></li>
<li><a href="#caliper-types">2. Types of vernier caliper</a></li>
<li><a href="#micrometer-types">3. Types of micrometer</a></li>
<li><a href="#least-count">4. Least count &amp; accuracy: the specs that matter</a></li>
<li><a href="#price">5. Price in India</a></li>
<li><a href="#toolkit">6. Dial indicators &amp; the wider metrology toolkit</a></li>
<li><a href="#top-picks">7. Top picks &amp; brands</a></li>
<li><a href="#shortlist">8. How to choose: a 4-step shortlist</a></li>
<li><a href="#faq">9. Frequently asked questions</a></li>
</ul>
</div>

<h2 id="difference">Vernier caliper vs micrometer: what&rsquo;s the difference?</h2>
<p>Both instruments measure size, but they are built for different jobs and different levels of precision:</p>
<ul>
<li><strong>Vernier caliper</strong> — a versatile tool that measures outside dimensions (diameter, width), inside dimensions (bore, slot), depth and steps, usually over a 0&ndash;150 mm or 0&ndash;200 mm range. Typical resolution is 0.02 mm (manual) or 0.01 mm (digital/dial). Your go-to instrument for general measurement.</li>
<li><strong>Micrometer</strong> — measures a single type of dimension (usually outside, in a narrow 25 mm band such as 0&ndash;25 mm or 25&ndash;50 mm) but with much higher precision: typically 0.001 mm (1 micron) resolution. Used when the tolerance is tight and a caliper is not accurate enough.</li>
</ul>
<p>Rule of thumb: reach for a caliper for everyday 0.01&ndash;0.02 mm work, and a micrometer when you need micron-level precision on a critical dimension such as a shaft journal, pin diameter or bearing seat.</p>
<p><a title="Insize 1103-150 Digital Caliper 150 mm Absolute System" href="/product/insize-1103-150-digital-calipersabsolute-system"><img title="Insize 1103-150 Digital Caliper 150 mm Absolute System" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603741993-588-img1.jpg" sizes="(max-width: 768px) 90vw, 420px" alt="Insize 1103-150 Digital Caliper showing LCD display, jaws and depth rod on a white background" width="420" height="420"></a></p>
<p><em>Insize 1103-150 Digital Caliper (0&ndash;150 mm, 0.01 mm), ₹2,641 + GST — the standard all-round choice for workshops and QC labs.</em></p>

<h2 id="caliper-types">Types of vernier caliper</h2>
<p>Three readout types are sold on Optima Connect&rsquo;s <a href="/category/vernier-caliper">vernier caliper category</a>:</p>
<h3>Digital (electronic) caliper</h3>
<p>An LCD shows the reading directly — no scale to interpret. Resolution is 0.01 mm, you can zero the display at any point, and most models switch between mm and inches. Batteries last months of normal use. The <a href="/product/insize-1103-150-digital-calipersabsolute-system">Insize 1103-150</a> (₹2,641 + GST) uses an Absolute System encoder so it retains its position after the battery is replaced — no need to slide to zero. The <a href="/product/insize-150-mm-digital-caliper-1139-150">Insize 1139-150</a> (₹1,042 + GST) is the entry-level digital option.</p>
<p><a title="Insize 1139-150 entry-level digital caliper 150 mm" href="/product/insize-150-mm-digital-caliper-1139-150"><img title="Insize 1139-150 entry-level digital caliper 150 mm" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603812780-718-img1.jpg" sizes="(max-width: 768px) 90vw, 420px" alt="Insize 1139-150 digital caliper with LCD display against a white background" width="420" height="420"></a></p>
<p><em>Insize 1139-150 Digital Caliper (0&ndash;150 mm), ₹1,042 + GST — the most affordable branded digital caliper in the range.</em></p>
<h3>Dial caliper</h3>
<p>A rotating dial pointer shows the fine reading; there is no battery to replace or run flat. The dial is robust and readable in poor light or with oily hands. The <a href="/product/insize-dial-vernier-caliper-1311-150a-150mm001mm">Insize 1311-150A</a> (₹3,487 + GST) gives 0.01 mm resolution and is a popular production-floor choice.</p>
<p><a title="Insize 1311-150A dial vernier caliper 150 mm 0.01 mm" href="/product/insize-dial-vernier-caliper-1311-150a-150mm001mm"><img title="Insize 1311-150A dial vernier caliper 150 mm 0.01 mm" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603831729-883-img1.jpg" sizes="(max-width: 768px) 90vw, 420px" alt="Insize 1311-150A dial caliper showing the red needle on the round dial face" width="420" height="420"></a></p>
<p><em>Insize 1311-150A Dial Caliper (0&ndash;150 mm, 0.01 mm), ₹3,487 + GST — no battery, robust on the shop floor.</em></p>
<h3>Manual (vernier scale) caliper</h3>
<p>The classic instrument: two engraved scales, the vernier main scale and a short vernier plate, read together to give 0.02 mm resolution. No battery, lowest cost, and entirely mechanical. The skill is reading the two scales correctly — once learned, it is reliable. Good for the apprentice workshop or any environment where electronics are avoided.</p>

<h2 id="micrometer-types">Types of micrometer</h2>
<p>Micrometers are purpose-built for specific measurement tasks. The <a href="/category/outside-micrometer">outside micrometer</a> is the most common, but the <a href="/category/precision-micrometer">full precision micrometer range</a> covers many geometries:</p>
<h3>Outside micrometer</h3>
<p>The standard type — flat anvil and spindle for measuring shafts, pins, sheet thickness and bar stock. Sold in 25 mm range steps: 0&ndash;25, 25&ndash;50, 50&ndash;75 mm and so on. The <a href="/product/insize-0-25-mm-outside-micrometer-3203-25a">Insize 3203-25A</a> (₹1,814 + GST) is the entry outside micrometer for 0&ndash;25 mm work.</p>
<p><a title="Insize 3203-25A outside micrometer 0-25 mm" href="/product/insize-0-25-mm-outside-micrometer-3203-25a"><img title="Insize 3203-25A outside micrometer 0-25 mm" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788604010500-828-img1.jpg" sizes="(max-width: 768px) 90vw, 420px" alt="Insize 3203-25A outside micrometer showing the C-shaped frame, anvil and thimble" width="420" height="420"></a></p>
<p><em>Insize 3203-25A Outside Micrometer (0&ndash;25 mm, 0.001 mm), ₹1,814 + GST — the starting point for micron-level measurement.</em></p>
<h3>Inside micrometer</h3>
<p>For bore and internal diameters where a bore gauge is not available. The measuring range is set by interchangeable rods.</p>
<h3>Depth micrometer</h3>
<p>For measuring slot, groove and hole depths with 0.001 mm precision. See the <a href="/category/depth-micrometer">depth micrometer range</a>.</p>
<h3>Special-anvil micrometers</h3>
<p>Point, disk, blade, tube and thread micrometers handle geometries that flat anvils cannot reach. The <a href="/product/insize-point-micrometer-3230-25a-0-25mm">Insize 3230-25A Point Micrometer</a> (₹5,050 + GST) uses pointed anvils to measure narrow grooves, keyways and small-radius features that a flat anvil would bridge across.</p>
<p><a title="Insize 3230-25A point micrometer 0-25 mm for grooves and keyways" href="/product/insize-point-micrometer-3230-25a-0-25mm"><img title="Insize 3230-25A point micrometer 0-25 mm for grooves and keyways" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603733949-550-img1.png" sizes="(max-width: 768px) 90vw, 420px" alt="Insize 3230-25A point micrometer with two pointed anvils on a white background" width="420" height="420"></a></p>
<p><em>Insize 3230-25A Point Micrometer (0&ndash;25 mm, 0.001 mm), ₹5,050 + GST — pointed anvils reach grooves and keyways a flat micrometer cannot.</em></p>

<h2 id="least-count">Least count &amp; accuracy: the specs that matter</h2>
<p>Do not buy on price alone — match the instrument to the tolerance you need to hold. Three numbers matter:</p>
<table>
<thead>
<tr>
<th>Instrument</th>
<th>Least count / resolution</th>
<th>Typical accuracy</th>
<th>Use when tolerance is&hellip;</th>
</tr>
</thead>
<tbody>
<tr>
<td>Manual vernier caliper</td>
<td>0.02 mm</td>
<td>&plusmn;0.03 mm</td>
<td>±0.1 mm or coarser</td>
</tr>
<tr>
<td>Digital caliper</td>
<td>0.01 mm</td>
<td>&plusmn;0.02 mm</td>
<td>±0.05 mm or coarser</td>
</tr>
<tr>
<td>Outside micrometer</td>
<td>0.001 mm</td>
<td>&plusmn;0.002 mm</td>
<td>±0.01 mm or coarser</td>
</tr>
</tbody>
</table>
<p><strong>Least count / resolution</strong> is the smallest division the tool can display. Your resolution must be finer than the tolerance: a 0.02 mm caliper cannot reliably confirm a 0.02 mm tolerance.</p>
<p><strong>Accuracy</strong> is how close the reading is to the true value — different from resolution. Even a 0.001 mm micrometer can be inaccurate if the spindle face is worn or the instrument is out of calibration. Check the maker&rsquo;s stated accuracy specification.</p>
<p><strong>Measuring range:</strong> calipers cover 0&ndash;150 mm or 0&ndash;200 mm in one span. Micrometers come in 25 mm steps — 0&ndash;25, 25&ndash;50 mm etc. Buy the range band that covers your largest part dimension, and add an extra range if your parts straddle two bands.</p>
<p><strong>Calibration:</strong> for QC work, ISO or NABL audits, buy a brand that supports calibration certificates. Pair with <a href="/category/pin-gauge-set">pin gauge sets</a> to verify the instrument between calibration intervals.</p>

<h2 id="price">Price in India</h2>
<p>All prices on Optima Connect are ex-GST; add 18% for the GST-inclusive invoice price. Registered businesses can claim input tax credit.</p>
<table>
<thead>
<tr>
<th>Instrument type</th>
<th>Starting price</th>
<th>Range</th>
</tr>
</thead>
<tbody>
<tr>
<td>Digital caliper (0&ndash;150 mm)</td>
<td>₹1,042 + GST</td>
<td>Up to ₹3,500+ for Absolute System</td>
</tr>
<tr>
<td>Dial caliper (0&ndash;150 mm)</td>
<td>₹3,487 + GST</td>
<td>Rises with range (300 mm: ₹6,277)</td>
</tr>
<tr>
<td>Outside micrometer (0&ndash;25 mm)</td>
<td>₹1,814 + GST</td>
<td>Rises with range (200&ndash;225 mm: ₹4,966)</td>
</tr>
<tr>
<td>Dial indicator (10 mm stroke)</td>
<td>₹1,628 + GST</td>
<td>Up to ₹4,004 for 30 mm long stroke</td>
</tr>
<tr>
<td>Compact dial indicator (5 mm)</td>
<td>₹2,306 + GST</td>
<td>Insize 2311-5</td>
</tr>
<tr>
<td>Point micrometer (0&ndash;25 mm)</td>
<td>₹5,050 + GST</td>
<td>Insize 3230-25A</td>
</tr>
</tbody>
</table>
<p><a title="Insize 2301-10 dial indicator 10 mm 0.01 mm" href="/product/insize-10-mm-dial-indicator-2301-10"><img title="Insize 2301-10 dial indicator 10 mm 0.01 mm" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788604008531-659-img1.jpg" sizes="(max-width: 768px) 90vw, 420px" alt="Insize 2301-10 dial indicator with 10 mm stroke showing the round dial face and lug back" width="420" height="420"></a></p>
<p><em>Insize 2301-10 Dial Indicator (10 mm, 0.01 mm), ₹1,628 + GST — the entry point for runout and comparison checks.</em></p>

<h2 id="toolkit">Dial indicators &amp; the wider metrology toolkit</h2>
<p>A <a href="/category/dial-indicator">dial indicator</a> mounted on a <a href="/category/magnetic-stand">magnetic stand</a> is the next instrument most workshops add after a caliper. It is used for runout checks (shaft, bearing seat, chuck), surface flatness comparisons and setting up workpieces. The <a href="/product/insize-compact-dial-indicator-5mm-2311-5">Insize 2311-5 Compact Dial Indicator</a> (5 mm stroke, 0.01 mm, ₹2,306 + GST) is a popular bench choice for its compact size.</p>
<p><a title="Insize 2311-5 compact dial indicator 5 mm" href="/product/insize-compact-dial-indicator-5mm-2311-5"><img title="Insize 2311-5 compact dial indicator 5 mm" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788604013550-152-img1.png" sizes="(max-width: 768px) 90vw, 420px" alt="Insize 2311-5 compact dial indicator with 5 mm stroke on a white background" width="420" height="420"></a></p>
<p><em>Insize 2311-5 Compact Dial Indicator (5 mm, 0.01 mm), ₹2,306 + GST — compact enough for a CNC chuck check.</em></p>
<p>Complete your metrology bench with:</p>
<ul>
<li><a href="/category/bore-gauge">Bore gauge</a> — for cylinder bore and blind hole diameters.</li>
<li><a href="/category/feeler-gauges">Feeler gauges</a> — for clearance checks on valves, bearings and plug gaps.</li>
<li><a href="/category/thickness-gages">Thickness gauges</a> — for sheet, plate and film thickness.</li>
<li><a href="/category/pin-gauge-set">Pin gauge sets</a> — for GO/NO-GO hole checks and instrument verification.</li>
<li><a href="/category/depth-micrometer">Depth micrometer</a> — for slot, groove and blind-hole depths at 0.001 mm precision.</li>
</ul>

<h2 id="top-picks">Top picks &amp; brands</h2>
<p>Optima Connect stocks measuring tools from <a href="/brand/insize">Insize</a> and <a href="/brand/r-tek">R-tek</a>. Mitutoyo instruments are also stocked; Insize is the best-value option for most buyers.</p>
<ul>
<li><strong><a href="/product/insize-1103-150-digital-calipersabsolute-system">Insize 1103-150 Digital Caliper</a> (0&ndash;150 mm)</strong> — Absolute System encoder, 0.01 mm, retains position after battery replacement. ₹2,641 + GST. <strong>Best all-round pick.</strong></li>
<li><strong><a href="/product/insize-dial-vernier-caliper-1311-150a-150mm001mm">Insize 1311-150A Dial Caliper</a> (0&ndash;150 mm)</strong> — battery-free, 0.01 mm, robust production-floor choice. ₹3,487 + GST. <strong>Best for shop-floor continuous use.</strong></li>
<li><strong><a href="/product/insize-150-mm-digital-caliper-1139-150">Insize 1139-150 Digital Caliper</a> (0&ndash;150 mm)</strong> — entry-level digital, 0.01 mm. ₹1,042 + GST. <strong>Best budget choice.</strong></li>
<li><strong><a href="/product/insize-0-25-mm-outside-micrometer-3203-25a">Insize 3203-25A Outside Micrometer</a> (0&ndash;25 mm)</strong> — 0.001 mm, hardened measuring faces. ₹1,814 + GST. <strong>Best entry micrometer.</strong></li>
<li><strong><a href="/product/insize-point-micrometer-3230-25a-0-25mm">Insize 3230-25A Point Micrometer</a> (0&ndash;25 mm)</strong> — pointed anvils for grooves, keyways and narrow features. ₹5,050 + GST. <strong>Best specialist micrometer.</strong></li>
<li><strong><a href="/product/insize-compact-dial-indicator-5mm-2311-5">Insize 2311-5 Compact Dial Indicator</a> (5 mm)</strong> — 0.01 mm, compact for bench and CNC work. ₹2,306 + GST.</li>
</ul>
<p>Browse the full <a href="/category/vernier-caliper">vernier caliper range</a>, <a href="/category/outside-micrometer">outside micrometer range</a> and <a href="/category/precision-micrometer">precision micrometer range</a> on Optima Connect.</p>

<h2 id="shortlist">How to choose: a quick 4-step shortlist</h2>
<ol>
<li><strong>Caliper or micrometer?</strong> Caliper for versatile 0.01&ndash;0.02 mm work across multiple dimension types. Micrometer for micron-level critical dimensions on a single type (outside/inside/depth).</li>
<li><strong>Pick the readout:</strong> digital (fastest, 0.01 mm, mm/inch switch) for most buyers; dial for battery-free shop-floor use; manual for the lowest cost and no electronics.</li>
<li><strong>Match the range to your parts:</strong> 0&ndash;150 mm or 0&ndash;200 mm caliper for most work; select the right 25 mm micrometer band for your critical dimension.</li>
<li><strong>Confirm accuracy &amp; calibration support:</strong> check the maker&rsquo;s stated accuracy spec; if you do QC or audits, buy from a brand that supports calibration certificates.</li>
</ol>
<p>Need help selecting the right instrument or a bulk/institutional quote? Call or WhatsApp <strong>+91 98182 30418</strong>, or <a href="/contact">request a bulk order quote</a>.</p>

<h2 id="faq">Frequently asked questions</h2>
<h3>What is the price of a vernier caliper in India?</h3>
<p>Digital vernier calipers on Optima Connect start from around ₹1,042 + GST for the <a href="/product/insize-150-mm-digital-caliper-1139-150">Insize 1139-150</a> and go up to ₹3,487 + GST for the <a href="/product/insize-dial-vernier-caliper-1311-150a-150mm001mm">Insize 1311-150A dial caliper</a>, with GST invoice and warranty. The popular <a href="/product/insize-1103-150-digital-calipersabsolute-system">Insize 1103-150</a> Absolute System digital caliper costs ₹2,641 + GST.</p>
<h3>What is the difference between a vernier caliper and a micrometer?</h3>
<p>A vernier caliper measures outside, inside, depth and step dimensions in a single tool, with 0.01&ndash;0.02 mm resolution across a 0&ndash;150 mm or wider range. A micrometer measures a single dimension type in a 25 mm band with 0.001 mm precision. Use a caliper for general measurement and a micrometer when the tolerance demands micron accuracy.</p>
<h3>What is the least count of a vernier caliper and micrometer?</h3>
<p>A manual vernier caliper has a least count of 0.02 mm. A digital caliper reads to 0.01 mm. A standard outside micrometer reads to 0.001 mm (1 micron). Your least count must be finer than the tolerance you are checking — a 0.02 mm instrument cannot confirm a 0.02 mm tolerance.</p>
<h3>Which is better, a digital or dial vernier caliper?</h3>
<p>A digital caliper offers 0.01 mm resolution, fastest reading speed and mm/inch switching, but needs a battery. A dial caliper is battery-free and suited to continuous production-floor use. Choose digital for office and inspection use; dial for a rugged environment or where batteries are inconvenient.</p>
<h3>Which is the best vernier caliper and micrometer brand in India?</h3>
<p><a href="/brand/insize">Insize</a> and Mitutoyo are the most trusted metrology brands in India, available on Optima Connect with GST invoice and warranty. The <a href="/product/insize-1103-150-digital-calipersabsolute-system">Insize 1103-150 digital caliper</a> (₹2,641 + GST) is a popular all-round choice, and the <a href="/product/insize-point-micrometer-3230-25a-0-25mm">Insize 3230-25A point micrometer</a> (₹5,050 + GST) is a specialist favourite.</p>
`
};

// ─── Mongoose schema ──────────────────────────────────────────────────────────

const blogSchema = new mongoose.Schema(
  {
    title:           { type: String, required: true },
    slug:            { type: String, required: true, unique: true },
    category:        String,
    author:          String,
    status:          String,
    excerpt:         String,
    metaTitle:       String,
    metaDescription: String,
    featuredImage:   String,
    tags:            [String],
    faqList:         [{ question: String, answer: String }],
    content:         String,
  },
  { timestamps: true }
);

async function run() {
  await mongoose.connect(uri);
  console.log('Connected to MongoDB');

  const Blog = mongoose.model('Blog', blogSchema);
  const result = await Blog.findOneAndUpdate(
    { slug: GUIDE_SLUG },
    { $set: GUIDE_DATA },
    { upsert: true, new: true, runValidators: true }
  );

  console.log(result ? `Upserted: ${result._id}` : 'No result');
  await mongoose.disconnect();
  console.log('Done. Blog slug:', GUIDE_SLUG);
}

if (require.main === module) {
  run().catch((err) => {
    console.error('Seed failed:', err.message);
    process.exit(1);
  });
}

module.exports = { GUIDE_DATA };
