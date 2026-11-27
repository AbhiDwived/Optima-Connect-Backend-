const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const uri = process.env.DATABASE_URL;
if (!uri) {
  console.error('DATABASE_URL is not set in .env');
  process.exit(1);
}

const GUIDE_SLUG = 'tachometer-buying-guide-india';

const GUIDE_DATA = {
  title: 'Tachometer Buying Guide India 2026: Types, Uses & Price',
  slug: GUIDE_SLUG,
  // Slugifies to "tachometer", which drives the Recommended Equipment block and the Browse All link
  category: 'Tachometer',
  author: 'Optima Connect Technical Team',
  status: 'published',
  excerpt:
    'Tachometer guide for India: contact vs laser, RPM by motor type, accuracy and stroboscopes, with MetroQ, HTC, UNI-T and Fluke picks from ₹948 + GST.',
  featuredImage: 'https://d1byysqtn3kc9d.cloudfront.net/blog/tachometer-buying-guide-india-9d202f01b09c.webp',
  tags: [
    'tachometer',
    'digital tachometer',
    'RPM meter',
    'laser tachometer',
    'non contact tachometer',
    'contact tachometer',
    'tachometer price in India',
    'photo tachometer',
    'stroboscope',
    'motor RPM',
    'MetroQ tachometer',
    'HTC tachometer',
    'UNI-T tachometer',
    'Fluke 931',
    'Testo 460'
  ],
  faqList: [
    {
      question: 'What is a tachometer used for?',
      answer:
        'A tachometer measures rotational speed, usually in RPM. It is used to check motors, fans, pumps, spindles, belts and conveyors. Contact models can also measure line speed and length.'
    },
    {
      question: 'What is the price of a tachometer in India?',
      answer:
        'On Optima Connect, tachometers cost ₹948 to ₹28,262 + GST. Basic laser, contact and combined models cost under ₹2,000 + GST, such as the MetroQ MTQ 236 at ₹1,557 + GST.'
    },
    {
      question: 'What is the difference between a contact and non-contact tachometer?',
      answer:
        'A contact tachometer touches the shaft with a rubber tip or wheel, and can also measure belt speed. A non-contact tachometer reads a reflective mark with a laser from a distance, so it is safer on exposed shafts.'
    },
    {
      question: 'How does a laser tachometer work?',
      answer:
        'It shines a laser at a shaft with a reflective mark. Each time the mark passes, it reflects the beam back to a sensor, and the meter turns those pulses into RPM.'
    },
    {
      question: 'What RPM should a 4-pole motor run at?',
      answer:
        'On a 50 Hz supply, a 4-pole motor has a synchronous speed of 1,500 RPM and usually runs near 1,440 RPM under load. Check the nameplate for the exact rated speed.'
    },
    {
      question: 'What is the difference between a tachometer and a stroboscope?',
      answer:
        'A tachometer counts rotation and shows RPM. A stroboscope flashes a light so a moving part looks still, which also gives the speed and lets you inspect the part while it runs. It needs no mark and no contact.'
    },
    {
      question: 'Why does my tachometer show double the speed?',
      answer:
        'It is probably seeing two reflections in each turn, such as a second mark, a keyway or a shiny bolt head. Use one mark and cover other shiny spots with matt tape.'
    }
  ],
  content: `
<p>A tachometer measures how fast something is turning, usually in revolutions per minute (RPM). Point a laser at a motor shaft, or press a rubber tip against it, and you get the number in about a second. That number tells you whether a motor is overloaded, a belt is slipping or a VFD is doing what its display claims.</p>
<p>This guide explains the types of tachometer, what RPM a healthy motor should show, how to read an accuracy spec, and which models in Optima Connect's <a href="/category/tachometer">tachometer range</a> suit which job. The category lists 20 instruments from 9 brands, including 2 stroboscopes, priced from ₹948 to ₹28,262 + GST. Specifications come from the product listings, and prices are ex-GST as shown on the site in October 2026.</p>
<table>
<tbody>
<tr>
<td>
<p><strong>Short answer:</strong> For shaft speed on running machines, buy a non-contact laser tachometer such as the MetroQ MTQ 234 (₹948 + GST). If you also need belt or conveyor speed, buy a combined contact and non-contact model such as the MetroQ MTQ 236 (₹1,557 + GST) or HTC TM-702 (₹1,948 + GST). For gears and fans you can't mark with tape, use a stroboscope.</p>
</td>
</tr>
</tbody>
</table>
<div class="mce-toc">
<h2>In this guide</h2>
<ul>
<li><a href="#what">1. What is a tachometer?</a></li>
<li><a href="#types">2. Types of tachometers</a></li>
<li><a href="#rpm">3. What RPM should a motor show?</a></li>
<li><a href="#choose">4. How to choose a tachometer: 6 things to check</a></li>
<li><a href="#best">5. Best tachometers in India 2026</a></li>
<li><a href="#price">6. Tachometer price in India</a></li>
<li><a href="#which">7. Which tachometer should you buy?</a></li>
<li><a href="#use">8. How to use a tachometer safely</a></li>
<li><a href="#buy">9. Buy tachometers online on Optima Connect</a></li>
<li><a href="#faq">10. Tachometer FAQs</a></li>
</ul>
</div>

<h2 id="what">1. What is a tachometer?</h2>
<p>A tachometer, also called an RPM meter or rev counter, is an instrument that measures rotational speed. Handheld digital tachometers count how many times a shaft or a mark passes in a set time, then show the result as RPM.</p>
<p>Don't confuse it with the dial in a car or on a bike. That's a tachometer too, but it's wired to the engine. This guide covers the handheld kind used for motors, fans, pumps, spindles and conveyors. For fault codes on vehicles, see our <a href="/category/automotive-diagnostic-meters">automotive diagnostic meters</a>.</p>

<h2 id="types">2. Types of tachometers</h2>
<table>
<thead>
<tr>
<th>Type</th>
<th>How it works</th>
<th>Best for</th>
<th>Watch out for</th>
</tr>
</thead>
<tbody>
<tr>
<td>Non-contact (laser or photo)</td>
<td>Reads a reflective mark on the shaft</td>
<td>Running shafts, fans, hot or hard-to-reach parts</td>
<td>Needs a mark and a clear line of sight</td>
</tr>
<tr>
<td>Contact</td>
<td>A rubber tip or wheel touches the shaft</td>
<td>Slow shafts, belts, conveyors, surface speed</td>
<td>You have to get close to moving parts</td>
</tr>
<tr>
<td>Combined</td>
<td>Both in one body</td>
<td>Maintenance teams with mixed jobs</td>
<td>A little larger</td>
</tr>
<tr>
<td>Stroboscope</td>
<td>Flashing light makes the part look still</td>
<td>Gears, fans, blades you can't tape or touch</td>
<td>Can lock onto the wrong speed</td>
</tr>
</tbody>
</table>
<h3>Non-contact laser tachometers</h3>
<p>You stick a small reflective mark on the shaft, aim the laser from a distance and read the number. The listings give working distances of 50&ndash;500 mm for most models, 50&ndash;200 mm for the <a href="/product/uni-t-ut373-mini-digital-non-contact-tachometer">UNI-T UT373</a> and 50&ndash;600 mm for the <a href="/product/beetech-b-tm2400-digital-tachometer">Beetech B-TM2400</a>. Because you stay back, this is the safer choice on exposed shafts.</p>
<p><a title="MetroQ MTQ 234 non-contact laser tachometer" href="/product/metroq-mtq-234-non-contact-laser-tachometer"><img title="MetroQ MTQ 234 non-contact laser tachometer" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603762322-945-img1.jpg" sizes="(max-width: 768px) 90vw, 420px" alt="MetroQ MTQ 234 non-contact laser tachometer" width="420" height="420"></a></p>
<p><em>A laser tachometer reads a running shaft from a distance (MetroQ MTQ 234, ₹948 + GST).</em></p>
<h3>Contact tachometers</h3>
<p>A contact tachometer has a spring-loaded tip that you hold against the centre of the shaft. Swap the tip for a wheel and it reads line speed in m/min on a belt, conveyor or roll, which a laser can't do. The <a href="/product/uni-t-ut372d-2-in-1-contact-and-non-contact-tachometer">UNI-T UT372D</a> listing gives surface speed with both a 0.1 m wheel and a 6-inch wheel.</p>
<h3>Combined tachometers</h3>
<p>These do both jobs in a slightly bigger body, so a combined model is usually the better buy once the price gap is small. In the MetroQ range, the combined MTQ 236 costs ₹1,557 + GST against ₹948 + GST for the laser-only MTQ 234.</p>
<p><a title="MetroQ MTQ 236 combined contact and non-contact tachometer" href="/product/metroq-mtq-236-combined-tachometer"><img title="MetroQ MTQ 236 combined contact and non-contact tachometer" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603760857-69-img1.jpg" sizes="(max-width: 768px) 90vw, 420px" alt="MetroQ MTQ 236 combined contact and non-contact tachometer" width="420" height="420"></a></p>
<p><em>A combined model has a contact tip and a laser (MetroQ MTQ 236, ₹1,557 + GST).</em></p>
<h3>Stroboscopes</h3>
<p>A stroboscope flashes a bright light. When the flash rate matches the rotation, the part looks frozen, and the flash rate is the speed. It also lets you inspect a moving gear, blade or coupling without stopping the machine. The <a href="/product/lutron-dt-2239a-digital-stroboscope">Lutron DT-2239A</a> uses a xenon lamp, and its listing asks for a 10-minute cooling period between cycles. The <a href="/product/htc-instruments-dt-2229-stroboscope">HTC DT-2229</a> runs on 220 V AC.</p>
<p>Check for false readings. A part also looks frozen at half its true speed, so double the flash rate. If the image still looks single and still, you weren't at the true speed.</p>
<p><a title="Lutron DT-2239A digital stroboscope" href="/product/lutron-dt-2239a-digital-stroboscope"><img title="Lutron DT-2239A digital stroboscope" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603883282-221-img1.jpg" sizes="(max-width: 768px) 90vw, 420px" alt="Lutron DT-2239A digital stroboscope" width="420" height="420"></a></p>
<p><em>A strobe shows a moving part as if it were still (Lutron DT-2239A, ₹14,117 + GST).</em></p>

<h2 id="rpm">3. What RPM should a motor show?</h2>
<p>This is the question most tachometer buyers are really asking. An AC motor's speed depends on the supply frequency and its number of poles:</p>
<p><strong>Synchronous speed (RPM) = 120 &times; frequency ÷ number of poles</strong></p>
<p>An induction motor always runs a little below that speed. The difference is called slip. On India's 50 Hz supply, these are the numbers to expect:</p>
<table>
<thead>
<tr>
<th>Motor poles</th>
<th>Synchronous speed</th>
<th>Typical speed under load</th>
</tr>
</thead>
<tbody>
<tr>
<td>2</td>
<td>3,000 RPM</td>
<td>About 2,880 RPM</td>
</tr>
<tr>
<td>4</td>
<td>1,500 RPM</td>
<td>About 1,440 RPM</td>
</tr>
<tr>
<td>6</td>
<td>1,000 RPM</td>
<td>About 960 RPM</td>
</tr>
<tr>
<td>8</td>
<td>750 RPM</td>
<td>About 720 RPM</td>
</tr>
</tbody>
</table>
<p>The nameplate gives the exact rated speed, so compare your reading with that. What the reading tells you:</p>
<ul>
<li><strong>At or just above the nameplate speed:</strong> the motor is healthy and running at or below full load.</li>
<li><strong>Well below the nameplate speed:</strong> check for overload or low voltage. Then put a <a href="/blog/clamp-meter-buying-guide-india">clamp meter</a> on it to confirm the current.</li>
<li><strong>A motor on a VFD:</strong> speed follows frequency, so a 4-pole motor at 25 Hz has a synchronous speed of 750 RPM. If the drive display and your tachometer disagree by much more than normal slip, investigate.</li>
</ul>
<h3>Checking a belt drive</h3>
<p>For a belt drive, driven RPM = motor RPM &times; motor pulley diameter ÷ driven pulley diameter. A 1,440 RPM motor with a 100 mm pulley driving a 200 mm pulley should turn the fan at about 720 RPM. If you read 680 RPM, the belt is slipping. Check the tension before you look for anything more expensive.</p>

<h2 id="choose">4. How to choose a tachometer: 6 things to check</h2>
<h3>1. Contact, non-contact or both</h3>
<p>Buy for your most common job. If anyone needs line speed on a belt or roll, you need contact.</p>
<h3>2. RPM range</h3>
<p>Most non-contact models read up to 99,999 RPM on a five-digit display, and contact models stop near 20,000 RPM. Slow shafts matter more than top speed. Listings start at 3 RPM on the MetroQ models and 10 RPM on the <a href="/product/uni-t-ut373-mini-digital-non-contact-tachometer">UNI-T UT373</a>, while the <a href="/product/testo-460-compact-optical-rpm-meter">Testo 460</a> starts at 100 RPM. So check the low end if you work with slow gearboxes.</p>
<h3>3. Accuracy</h3>
<p>Accuracy is written as a percentage of the reading plus a number of digits. Do the sum at your working speed. At 1,500 RPM with 1 RPM resolution, &plusmn;(0.05% + 1 digit) gives about &plusmn;2 RPM, while &plusmn;(0.1% + 5 digits) gives about &plusmn;7 RPM. The <a href="/product/fluke-931-esp-contact-and-non-contact-tachometer">Fluke 931 ESP</a> and <a href="/product/uni-t-ut372d-2-in-1-contact-and-non-contact-tachometer">UNI-T UT372D</a> list &plusmn;0.02%. For checking a motor, either is fine. For calibration work, the better spec matters.</p>
<h3>4. Working distance</h3>
<p>A longer distance keeps you away from the shaft. If guards limit your position, check that your model reaches.</p>
<h3>5. Laser class</h3>
<p>Listings show Class II on the <a href="/product/r-tek-rt-6236p-tachometer-rpm-meter">R-tek RT-6236P</a> and Class 3R on the Insize non-contact models. Never point any laser at eyes, and keep the reflective mark away from people's line of sight.</p>
<h3>6. Extra functions</h3>
<p>Most models hold max, min and last reading. Others add counting, frequency and length. The <a href="/product/uni-t-ut373-mini-digital-non-contact-tachometer">UT373</a> counts up to 99,999, and the <a href="/product/insize-9222-199-contact-digital-tachometer">Insize 9222-199</a> stores 100 readings. Warranty terms differ, so check the listing: the UNI-T UT372D and the Fluke models list 1 year.</p>

<h2 id="best">5. Best tachometers in India 2026</h2>
<p>These nine models cover most jobs, listed from lowest to highest price. Prices are ex-GST; add 18% for the invoice price.</p>
<table>
<thead>
<tr>
<th>Model</th>
<th>Image</th>
<th>Type</th>
<th>RPM range</th>
<th>Price (+ GST)</th>
</tr>
</thead>
<tbody>
<tr>
<td><a href="/product/metroq-mtq-234-non-contact-laser-tachometer">MetroQ MTQ 234</a></td>
<td><a title="MetroQ MTQ 234 tachometer" href="/product/metroq-mtq-234-non-contact-laser-tachometer"><img title="MetroQ MTQ 234 tachometer" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603762322-945-img1.jpg" alt="MetroQ MTQ 234 tachometer" width="80" height="80"></a></td>
<td>Non-contact</td>
<td>From 3 RPM</td>
<td>₹948</td>
</tr>
<tr>
<td><a href="/product/metroq-mtq-236-combined-tachometer">MetroQ MTQ 236</a></td>
<td><a title="MetroQ MTQ 236 tachometer" href="/product/metroq-mtq-236-combined-tachometer"><img title="MetroQ MTQ 236 tachometer" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603760857-69-img1.jpg" alt="MetroQ MTQ 236 tachometer" width="80" height="80"></a></td>
<td>Combined</td>
<td>Contact 3&ndash;19,999</td>
<td>₹1,557</td>
</tr>
<tr>
<td><a href="/product/htc-instruments-tm-702-contactnon-contact-tachometer">HTC TM-702</a></td>
<td><a title="HTC TM-702 tachometer" href="/product/htc-instruments-tm-702-contactnon-contact-tachometer"><img title="HTC TM-702 tachometer" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603877880-52-img1.png" alt="HTC TM-702 tachometer" width="80" height="80"></a></td>
<td>Combined</td>
<td>10&ndash;99,999 non-contact</td>
<td>₹1,948</td>
</tr>
<tr>
<td><a href="/product/uni-t-ut373-mini-digital-non-contact-tachometer">UNI-T UT373</a></td>
<td><a title="UNI-T UT373 tachometer" href="/product/uni-t-ut373-mini-digital-non-contact-tachometer"><img title="UNI-T UT373 tachometer" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603972434-639-img1.jpg" alt="UNI-T UT373 tachometer" width="80" height="80"></a></td>
<td>Non-contact</td>
<td>10&ndash;99,999</td>
<td>₹2,064</td>
</tr>
<tr>
<td><a href="/product/insize-contactnon-contact-tachometer-9225-405">Insize 9225-405</a></td>
<td><a title="Insize 9225-405 tachometer" href="/product/insize-contactnon-contact-tachometer-9225-405"><img title="Insize 9225-405 tachometer" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603781342-448-img1.jpg" alt="Insize 9225-405 tachometer" width="80" height="80"></a></td>
<td>Combined</td>
<td>2.5&ndash;99,999 non-contact</td>
<td>₹4,453</td>
</tr>
<tr>
<td><a href="/product/uni-t-ut372d-2-in-1-contact-and-non-contact-tachometer">UNI-T UT372D</a></td>
<td><a title="UNI-T UT372D tachometer" href="/product/uni-t-ut372d-2-in-1-contact-and-non-contact-tachometer"><img title="UNI-T UT372D tachometer" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603776673-990-img1.jpg" alt="UNI-T UT372D tachometer" width="80" height="80"></a></td>
<td>Combined</td>
<td>1&ndash;99,999 non-contact</td>
<td>₹8,252</td>
</tr>
<tr>
<td><a href="/product/lutron-dt-2239a-digital-stroboscope">Lutron DT-2239A</a></td>
<td><a title="Lutron DT-2239A stroboscope" href="/product/lutron-dt-2239a-digital-stroboscope"><img title="Lutron DT-2239A stroboscope" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603883282-221-img1.jpg" alt="Lutron DT-2239A stroboscope" width="80" height="80"></a></td>
<td>Stroboscope</td>
<td>See listing</td>
<td>₹14,117</td>
</tr>
<tr>
<td><a href="/product/fluke-930-esp-non-contact-tachometer">Fluke 930 ESP</a></td>
<td><a title="Fluke 930 ESP tachometer" href="/product/fluke-930-esp-non-contact-tachometer"><img title="Fluke 930 ESP tachometer" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603789179-705-img1.jpg" alt="Fluke 930 ESP tachometer" width="80" height="80"></a></td>
<td>Non-contact</td>
<td>1&ndash;99,999</td>
<td>₹18,630</td>
</tr>
<tr>
<td><a href="/product/fluke-931-esp-contact-and-non-contact-tachometer">Fluke 931 ESP</a></td>
<td><a title="Fluke 931 ESP tachometer" href="/product/fluke-931-esp-contact-and-non-contact-tachometer"><img title="Fluke 931 ESP tachometer" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603789158-934-img1.jpg" alt="Fluke 931 ESP tachometer" width="80" height="80"></a></td>
<td>Combined</td>
<td>1&ndash;99,999 non-contact</td>
<td>₹28,262</td>
</tr>
</tbody>
</table>
<p><a href="/category/tachometer" style="background:#0A3D62;color:#ffffff;padding:12px 24px;border-radius:8px;font-weight:600;">See all 20 tachometers and live prices &rarr;</a></p>
<h3>MetroQ MTQ 234: best low-cost laser tachometer</h3>
<p>The <a href="/product/metroq-mtq-234-non-contact-laser-tachometer">MTQ 234</a> is the cheapest model in the category and has a five-digit display, starting from 3 RPM. The listing has few other details, so treat it as a simple shaft speed checker. <strong>Best for:</strong> electricians and motor rewinders who need a quick RPM reading.</p>
<h3>HTC TM-702: best value combined tachometer</h3>
<p><a title="HTC TM-702 contact and non-contact tachometer" href="/product/htc-instruments-tm-702-contactnon-contact-tachometer"><img title="HTC TM-702 contact and non-contact tachometer" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603877880-52-img1.png" sizes="(max-width: 768px) 90vw, 420px" alt="HTC TM-702 contact and non-contact tachometer" width="420" height="420"></a></p>
<p><em>HTC TM-702 (₹1,948 + GST): contact and laser in one body.</em></p>
<p>The <a href="/product/htc-instruments-tm-702-contactnon-contact-tachometer">TM-702</a> reads 10&ndash;99,999 RPM non-contact and 1&ndash;19,999 RPM contact, with 0.1 RPM resolution at low speed and &plusmn;(0.05% + 1) non-contact accuracy. Range selection is automatic. <strong>Best for:</strong> plant maintenance teams with one meter for every job.</p>
<h3>UNI-T UT372D: best for line speed</h3>
<p><a title="UNI-T UT372D contact and non-contact tachometer" href="/product/uni-t-ut372d-2-in-1-contact-and-non-contact-tachometer"><img title="UNI-T UT372D contact and non-contact tachometer" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603776673-990-img1.jpg" sizes="(max-width: 768px) 90vw, 420px" alt="UNI-T UT372D contact and non-contact tachometer" width="420" height="420"></a></p>
<p><em>UNI-T UT372D (₹8,252 + GST): RPM, frequency, count, surface speed and length.</em></p>
<p>The <a href="/product/uni-t-ut372d-2-in-1-contact-and-non-contact-tachometer">UT372D</a> measures contact and non-contact RPM, frequency, count, surface speed and length at &plusmn;0.02% &plusmn;1 digit. It comes with a 1-year warranty listed. <strong>Best for:</strong> paper, textile, packaging and printing lines where belt speed matters as much as shaft speed.</p>
<h3>Fluke 931 ESP: best for heavy industry</h3>
<p><a title="Fluke 931 ESP contact and non-contact tachometer" href="/product/fluke-931-esp-contact-and-non-contact-tachometer"><img title="Fluke 931 ESP contact and non-contact tachometer" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603789158-934-img1.jpg" sizes="(max-width: 768px) 90vw, 420px" alt="Fluke 931 ESP contact and non-contact tachometer" width="420" height="420"></a></p>
<p><em>Fluke 931 ESP (₹28,262 + GST): optical and contact, with a 1-year warranty listed.</em></p>
<p>The <a href="/product/fluke-931-esp-contact-and-non-contact-tachometer">931 ESP</a> reads 1&ndash;99,999 RPM optically and 1&ndash;19,999 RPM by contact, at &plusmn;0.02%. The optical-only <a href="/product/fluke-930-esp-non-contact-tachometer">930 ESP</a> costs ₹18,630 + GST. <strong>Best for:</strong> plants that standardise on Fluke, and maintenance teams in automotive, textile, paper and metal works.</p>

<h2 id="price">6. Tachometer price in India</h2>
<p>Tachometers on Optima Connect run from ₹948 to ₹28,262 + GST. Here's what each budget buys, based on all 20 listings in October 2026:</p>
<table>
<thead>
<tr>
<th>Price (+ GST)</th>
<th>Listings</th>
<th>What you get</th>
<th>Examples</th>
</tr>
</thead>
<tbody>
<tr>
<td>Under ₹2,000</td>
<td>6</td>
<td>Laser, contact and combined basics</td>
<td><a href="/product/metroq-mtq-235-contact-tachometer">MetroQ MTQ 235</a> (₹1,083), <a href="/product/beetech-b-tm2400-digital-tachometer">Beetech B-TM2400</a> (₹1,943)</td>
</tr>
<tr>
<td>₹2,000&ndash;₹5,000</td>
<td>4</td>
<td>Branded non-contact and combined models</td>
<td><a href="/product/uni-t-ut373-mini-digital-non-contact-tachometer">UNI-T UT373</a> (₹2,064), <a href="/product/insize-non-contact-tachometer-9223-120">Insize 9223-120</a> (₹2,821)</td>
</tr>
<tr>
<td>₹5,000&ndash;₹10,000</td>
<td>5</td>
<td>Higher accuracy, memory, a mains stroboscope</td>
<td><a href="/product/insize-9222-199-contact-digital-tachometer">Insize 9222-199</a> (₹7,792), <a href="/product/lutron-dt-2230-pocket-contact-tachometer">Lutron DT-2230</a> (₹8,781)</td>
</tr>
<tr>
<td>₹10,000&ndash;₹20,000</td>
<td>3</td>
<td>Lutron and Fluke</td>
<td><a href="/product/lutron-dt-2236-electronic-digital-tachometer">Lutron DT-2236</a> (₹10,681), <a href="/product/fluke-930-esp-non-contact-tachometer">Fluke 930 ESP</a> (₹18,630)</td>
</tr>
<tr>
<td>Above ₹20,000</td>
<td>2</td>
<td>Precision branded models</td>
<td><a href="/product/testo-460-compact-optical-rpm-meter">Testo 460</a> (₹25,254), <a href="/product/fluke-931-esp-contact-and-non-contact-tachometer">Fluke 931 ESP</a> (₹28,262)</td>
</tr>
</tbody>
</table>
<p><strong>Price with GST:</strong> listed prices are ex-GST. Add 18% for the invoice price, so a ₹1,557 tachometer costs about ₹1,838 and a ₹8,252 model about ₹9,738.</p>

<h2 id="which">7. Which tachometer should you buy?</h2>
<table>
<thead>
<tr>
<th>Your work</th>
<th>Recommended</th>
<th>Why</th>
</tr>
</thead>
<tbody>
<tr>
<td>Motor checks by an electrician</td>
<td><a href="/product/metroq-mtq-234-non-contact-laser-tachometer">MetroQ MTQ 234</a> (₹948)</td>
<td>Low cost, non-contact</td>
</tr>
<tr>
<td>General plant maintenance</td>
<td><a href="/product/htc-instruments-tm-702-contactnon-contact-tachometer">HTC TM-702</a> (₹1,948)</td>
<td>Contact and laser</td>
</tr>
<tr>
<td>Belts, conveyors, rolls</td>
<td><a href="/product/metroq-mtq-235-contact-tachometer">MetroQ MTQ 235</a> (₹1,083) or <a href="/product/uni-t-ut372d-2-in-1-contact-and-non-contact-tachometer">UNI-T UT372D</a> (₹8,252)</td>
<td>Line speed</td>
</tr>
<tr>
<td>Counting or batching</td>
<td><a href="/product/uni-t-ut373-mini-digital-non-contact-tachometer">UNI-T UT373</a> (₹2,064)</td>
<td>Count mode</td>
</tr>
<tr>
<td>Gears, fans, blades</td>
<td><a href="/product/lutron-dt-2239a-digital-stroboscope">Lutron DT-2239A</a> (₹14,117)</td>
<td>No mark needed, and you can inspect while it runs</td>
</tr>
<tr>
<td>Pocket instrument for HVAC</td>
<td><a href="/product/testo-460-compact-optical-rpm-meter">Testo 460</a> (₹25,254)</td>
<td>Compact optical</td>
</tr>
<tr>
<td>Audit-grade maintenance</td>
<td><a href="/product/fluke-931-esp-contact-and-non-contact-tachometer">Fluke 931 ESP</a> (₹28,262)</td>
<td>&plusmn;0.02%</td>
</tr>
</tbody>
</table>
<p>All prices above are + GST.</p>

<h2 id="use">8. How to use a tachometer safely</h2>
<ol>
<li><strong>Stop the machine to fit the mark.</strong> Isolate it, then stick a small reflective mark on a clean, dry part of the shaft. Never reach in while it's running.</li>
<li><strong>Use one mark.</strong> Two marks double the reading. A shiny keyway or bolt head can do the same, so cover it with matt tape if the number looks wrong.</li>
<li><strong>Hold the meter steady.</strong> Aim within the listed distance, as square to the shaft as you can.</li>
<li><strong>Wait for the reading to settle.</strong> At low RPM, a meter can take several seconds to update.</li>
<li><strong>For a contact reading, press gently into the shaft centre.</strong> Heavy pressure can slow a small shaft and lower your reading. Keep loose sleeves and gloves away from moving parts.</li>
<li><strong>Use the wheel for line speed.</strong> Press it flat on the belt or roll, in line with the direction of travel.</li>
<li><strong>Check that the number makes sense.</strong> Compare it with the nameplate or the <a href="#rpm">RPM table</a>.</li>
</ol>

<h2 id="buy">9. Buy tachometers online on Optima Connect</h2>
<p>Every model in this guide is listed on the <a href="/category/tachometer">tachometer category page</a> with a GST invoice and pan-India delivery from verified sellers. Shop by brand on the <a href="/brand/metroq">MetroQ</a>, <a href="/brand/htc-instruments">HTC Instruments</a>, <a href="/brand/uni-t">UNI-T</a>, <a href="/brand/insize">Insize</a> and <a href="/brand/fluke">Fluke</a> pages, or complete your motor test kit with:</p>
<ul>
<li><a href="/category/clamp-meter">Clamp meters</a> to check current while you check speed</li>
<li><a href="/category/multimeter">Digital multimeters</a> for voltage and continuity</li>
<li><a href="/category/insulation-tester">Insulation testers</a> for motor windings</li>
<li><a href="/category/thermal-imager">Thermal imagers</a> to find hot bearings and couplings</li>
</ul>
<p>Buying for a team or a site? <a href="/bulk-order">Place a bulk order</a> or <a href="/request-quote">request a quote</a>.</p>
<p><a href="/category/tachometer" style="background:#0A3D62;color:#ffffff;padding:12px 24px;border-radius:8px;font-weight:600;">Shop tachometers &rarr;</a></p>

<h2 id="faq">10. Tachometer FAQs</h2>
<h3>What is a tachometer used for?</h3>
<p>A tachometer measures rotational speed, usually in RPM. It is used to check motors, fans, pumps, spindles, belts and conveyors. Contact models can also measure line speed and length.</p>
<h3>What is the price of a tachometer in India?</h3>
<p>On Optima Connect, tachometers cost ₹948 to ₹28,262 + GST. Basic laser, contact and combined models cost under ₹2,000 + GST, such as the <a href="/product/metroq-mtq-236-combined-tachometer">MetroQ MTQ 236</a> at ₹1,557 + GST.</p>
<h3>What is the difference between a contact and non-contact tachometer?</h3>
<p>A contact tachometer touches the shaft with a rubber tip or wheel, and can also measure belt speed. A non-contact tachometer reads a reflective mark with a laser from a distance, so it is safer on exposed shafts.</p>
<h3>How does a laser tachometer work?</h3>
<p>It shines a laser at a shaft with a reflective mark. Each time the mark passes, it reflects the beam back to a sensor, and the meter turns those pulses into RPM.</p>
<h3>What RPM should a 4-pole motor run at?</h3>
<p>On a 50 Hz supply, a 4-pole motor has a synchronous speed of 1,500 RPM and usually runs near 1,440 RPM under load. Check the nameplate for the exact rated speed.</p>
<h3>What is the difference between a tachometer and a stroboscope?</h3>
<p>A tachometer counts rotation and shows RPM. A stroboscope flashes a light so a moving part looks still, which also gives the speed and lets you inspect the part while it runs. It needs no mark and no contact.</p>
<h3>Why does my tachometer show double the speed?</h3>
<p>It is probably seeing two reflections in each turn, such as a second mark, a keyway or a shiny bolt head. Use one mark and cover other shiny spots with matt tape.</p>
`
};

async function seedGuide() {
  console.log('Connecting to MongoDB Atlas...');
  await mongoose.connect(uri);
  console.log('✅ Connected.');

  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('Database handle is undefined.');
  }

  const blogsCollection = db.collection('blogs');

  console.log(`Checking if blog post '${GUIDE_SLUG}' exists...`);
  const existing = await blogsCollection.findOne({ slug: GUIDE_SLUG });

  const now = new Date();
  const docToSave = {
    ...GUIDE_DATA,
    publishedAt: existing && existing.publishedAt ? existing.publishedAt : now,
    updatedAt: now,
  };

  const result = await blogsCollection.findOneAndUpdate(
    { slug: GUIDE_SLUG },
    {
      $set: docToSave,
      $setOnInsert: { createdAt: now, views: 0 },
    },
    { upsert: true, returnDocument: 'after' }
  );

  console.log(`✅ Successfully upserted guide blog post!`);
  console.log(`Title: ${result ? result.title : GUIDE_DATA.title}`);
  console.log(`Slug: ${result ? result.slug : GUIDE_DATA.slug}`);
  console.log(`Status: ${result ? result.status : GUIDE_DATA.status}`);

  await mongoose.disconnect();
  console.log('🔌 Disconnected from MongoDB.');
}

if (require.main === module) {
  seedGuide().catch((err) => {
    console.error('Error seeding guide:', err);
    process.exit(1);
  });
}

module.exports = { GUIDE_DATA };
