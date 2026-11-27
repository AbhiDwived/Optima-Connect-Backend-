const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const uri = process.env.DATABASE_URL;
if (!uri) {
  console.error('DATABASE_URL is not set in .env');
  process.exit(1);
}

const GUIDE_SLUG = 'oscilloscope-buying-guide-india';

const GUIDE_DATA = {
  title: 'Oscilloscope Buying Guide India 2026: Types, Specs & Price',
  slug: GUIDE_SLUG,
  // Slugifies to "oscilloscope", which drives the Recommended Equipment block and the Browse All link
  category: 'Oscilloscope',
  author: 'Optima Connect Technical Team',
  status: 'published',
  excerpt:
    'Oscilloscope buying guide for India: bandwidth, sample rate, memory and probes, with OWON, UNI-T, Hantek, Rigol and FNIRSI picks from ₹2,343 + GST.',
  featuredImage: 'https://d1byysqtn3kc9d.cloudfront.net/blog/oscilloscope-buying-guide-india-535e54a0517b.webp',
  tags: [
    'oscilloscope',
    'digital oscilloscope',
    'DSO',
    'digital storage oscilloscope',
    'oscilloscope price in India',
    'handheld oscilloscope',
    'USB oscilloscope',
    '100 MHz oscilloscope',
    'oscilloscope bandwidth',
    'oscilloscope probe',
    'OWON oscilloscope',
    'UNI-T oscilloscope',
    'Hantek oscilloscope',
    'Rigol oscilloscope',
    'FNIRSI oscilloscope'
  ],
  faqList: [
    {
      question: 'What is an oscilloscope used for?',
      answer:
        'An oscilloscope shows how a voltage changes over time. It is used to check waveforms, ripple, noise, PWM, data signals and faults in electronics, power supplies, motor drives and vehicles.'
    },
    {
      question: 'What is the price of an oscilloscope in India?',
      answer:
        'On Optima Connect, oscilloscopes cost ₹2,343 to ₹3,45,690 + GST. Handheld and USB models start under ₹10,000 + GST, and 100 MHz models start at ₹11,865 + GST.'
    },
    {
      question: 'How much bandwidth do I need in an oscilloscope?',
      answer:
        'Buy at least 5 times the highest frequency you need to measure. For most electronics work, 100 MHz is a good choice. Audio and slow signals can use 20 to 50 MHz.'
    },
    {
      question: 'What is the difference between bandwidth and sample rate?',
      answer:
        'Bandwidth is the highest frequency the input can pass accurately. Sample rate is how many points the scope captures each second. Aim for a sample rate of at least 2.5 to 5 times the bandwidth.'
    },
    {
      question: 'What does a 10× probe do?',
      answer:
        'A 10× probe divides the signal by ten and loads the circuit less than a 1× setting. It suits most work and extends the voltage you can measure. Set the same ratio in the scope menu.'
    },
    {
      question: 'Can I measure mains voltage with an oscilloscope?',
      answer:
        'Only with the right accessories. Use a high-voltage differential probe or an isolated instrument. Never clip a standard probe ground to a live point on a mains-powered benchtop scope, because that ground is connected to earth.'
    },
    {
      question: 'Is a handheld oscilloscope better than a benchtop?',
      answer:
        'A handheld suits field work because it runs on a battery and often includes a multimeter. A benchtop has a bigger screen and, usually, more features for the money. Choose by where you do most of your work.'
    },
    {
      question: 'Is a 12-bit oscilloscope worth it?',
      answer:
        'It is worth it when you measure small signals on top of larger ones, such as power rail ripple or sensor outputs. A 12-bit scope has 4,096 levels against 256 on an 8-bit scope. For general digital work, 8-bit is enough.'
    }
  ],
  content: `
<p>A multimeter gives you one number. An oscilloscope shows you the whole waveform, so you can see what that number was hiding: ripple on a power supply, ringing on a switching signal, a glitch that lasts a few nanoseconds. If you've ever had a circuit read the right voltage and still misbehave, this is the instrument that shows you why.</p>
<p>This guide explains what the main specifications mean, how much bandwidth you really need, how to stay safe on mains circuits, and which models in Optima Connect's <a href="/category/oscilloscope">oscilloscope range</a> suit which job. The category has 102 listings, 99 of them oscilloscopes, from <a href="/brand/uni-t">UNI-T</a>, <a href="/brand/owon">OWON</a>, <a href="/brand/hantek">Hantek</a>, <a href="/brand/fnirsi">FNIRSI</a>, <a href="/brand/rigol">Rigol</a> and <a href="/brand/htc-instruments">HTC Instruments</a>, priced from ₹2,343 to ₹3,45,690 + GST. Specifications come from the product listings, and prices are ex-GST as shown on the site in October 2026.</p>
<table>
<tbody>
<tr>
<td>
<p><strong>Short answer:</strong> For most electronics work, buy a 2-channel, 100 MHz, 1 GSa/s benchtop scope such as the OWON SDS1102+ (₹17,436 + GST) or Hantek DSO2C10 (₹17,634 + GST). For field work, choose a handheld such as the Hantek 2D72 (₹9,116 + GST). Pay more for deep memory, 4 channels or 12-bit resolution only when your work needs them.</p>
</td>
</tr>
</tbody>
</table>
<div class="mce-toc">
<h2>In this guide</h2>
<ul>
<li><a href="#what">1. What does an oscilloscope do?</a></li>
<li><a href="#types">2. Types of oscilloscopes</a></li>
<li><a href="#choose">3. How to choose an oscilloscope: 7 specs that matter</a></li>
<li><a href="#best">4. Best oscilloscopes in India 2026</a></li>
<li><a href="#price">5. Oscilloscope price in India</a></li>
<li><a href="#brands">6. Oscilloscope brands in India</a></li>
<li><a href="#which">7. Which oscilloscope should you buy?</a></li>
<li><a href="#use">8. How to use an oscilloscope safely</a></li>
<li><a href="#buy">9. Buy oscilloscopes online on Optima Connect</a></li>
<li><a href="#faq">10. Oscilloscope FAQs</a></li>
</ul>
</div>

<h2 id="what">1. What does an oscilloscope do?</h2>
<p>An oscilloscope plots voltage against time. The vertical axis shows voltage, the horizontal axis shows time, and the trace shows how a signal changes. From that one picture you can read amplitude, frequency, rise time, noise and distortion, and you can catch events that are over in an instant.</p>
<p>Nearly every scope sold today is digital. A digital storage oscilloscope (DSO) samples the input, stores it in memory and draws it on a screen, so you can freeze a waveform and measure it. The category still has one analogue-branded model, but digital is what you want.</p>
<p><a title="OWON SDS1102+ 100 MHz digital oscilloscope" href="/product/owon-sds1102-digital-oscilloscope-with-function-generator"><img title="OWON SDS1102+ 100 MHz digital oscilloscope" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603808704-545-img1.jpg" sizes="(max-width: 768px) 90vw, 420px" alt="OWON SDS1102+ 100 MHz digital oscilloscope" width="420" height="420"></a></p>
<p><em>A 100 MHz, 2-channel benchtop scope suits most electronics work (OWON SDS1102+, ₹17,436 + GST).</em></p>
<h3>Oscilloscope vs multimeter</h3>
<table>
<thead>
<tr>
<th></th>
<th>Oscilloscope</th>
<th><a href="/category/multimeter">Digital multimeter</a></th>
</tr>
</thead>
<tbody>
<tr>
<td>What it shows</td>
<td>The waveform over time</td>
<td>One number</td>
</tr>
<tr>
<td>Best for</td>
<td>Signals that change: PWM, ripple, data, glitches</td>
<td>Steady voltage, current, resistance</td>
</tr>
<tr>
<td>Precision on DC</td>
<td>Lower</td>
<td>Higher</td>
</tr>
<tr>
<td>Current and resistance</td>
<td>Not directly</td>
<td>Yes</td>
</tr>
</tbody>
</table>
<p>Most workbenches need both. If you only check voltages and continuity, read our <a href="/blog/best-multimeter-in-india-buying-guide">multimeter guide</a> first and save your money.</p>

<h2 id="types">2. Types of oscilloscopes</h2>
<table>
<thead>
<tr>
<th>Type</th>
<th>Example</th>
<th>Best for</th>
<th>Trade-off</th>
</tr>
</thead>
<tbody>
<tr>
<td>Benchtop</td>
<td><a href="/product/owon-sds1102-digital-oscilloscope-with-function-generator">OWON SDS1102+</a> (₹17,436)</td>
<td>Labs, repair benches, colleges</td>
<td>Needs a table and mains power</td>
</tr>
<tr>
<td>Handheld 3-in-1</td>
<td><a href="/product/hantek-2d72-handheld-oscilloscope">Hantek 2D72</a> (₹9,116)</td>
<td>Field service, panels, vehicles</td>
<td>Small screen and shallow memory</td>
</tr>
<tr>
<td>USB or PC</td>
<td><a href="/product/hantek-6022be-pc-usb-oscilloscope">Hantek 6022BE</a> (₹6,230)</td>
<td>Students and low-budget benches</td>
<td>Needs a laptop</td>
</tr>
<tr>
<td>Mini</td>
<td><a href="/product/fnirsi-dso152-oscilloscope">FNIRSI DSO152</a> (₹2,343)</td>
<td>Audio and learning</td>
<td>Very low bandwidth</td>
</tr>
<tr>
<td>High-resolution (12-bit)</td>
<td><a href="/product/rigol-dho804-oscilloscope-70-mhz-4-channels">Rigol DHO804</a> (₹44,531)</td>
<td>Power rails, sensors, small signals</td>
<td>Costs more</td>
</tr>
<tr>
<td>Mixed signal (MSO)</td>
<td><a href="/product/uni-t-mso1154hd-150-mhz-4-channel-12-bit-mixed-signal-oscilloscope">UNI-T MSO1154HD</a> (₹86,048)</td>
<td>Embedded systems with digital buses</td>
<td>Costs the most</td>
</tr>
</tbody>
</table>
<p><a title="Hantek 2D72 handheld oscilloscope with probes" href="/product/hantek-2d72-handheld-oscilloscope"><img title="Hantek 2D72 handheld oscilloscope with probes" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603857078-157-img1.jpg" sizes="(max-width: 768px) 90vw, 420px" alt="Hantek 2D72 handheld oscilloscope with probes" width="420" height="420"></a></p>
<p><em>Handhelds combine a scope, multimeter and signal generator (Hantek 2D72, ₹9,116 + GST).</em></p>

<h2 id="choose">3. How to choose an oscilloscope: 7 specs that matter</h2>
<h3>1. Bandwidth</h3>
<p>Bandwidth is the frequency where the scope's reading has dropped by 3 dB. A signal at that frequency reads about 30% too low. Buy at least <strong>5 times the highest frequency you need to measure</strong>, so the error stays near 2%. A 20 MHz square wave needs a 100 MHz scope, because its sharp edges carry higher frequencies than 20 MHz.</p>
<table>
<thead>
<tr>
<th>What you work on</th>
<th>Typical frequency</th>
<th>Bandwidth to buy</th>
</tr>
</thead>
<tbody>
<tr>
<td>Audio, sensors, slow PWM</td>
<td>Up to 100 kHz</td>
<td>20&ndash;50 MHz</td>
</tr>
<tr>
<td>Arduino, SMPS, motor drives</td>
<td>Up to 10 MHz</td>
<td>50&ndash;100 MHz</td>
</tr>
<tr>
<td>Faster microcontrollers, SPI, CAN</td>
<td>Up to 40 MHz</td>
<td>200 MHz</td>
</tr>
<tr>
<td>Fast digital and RF design</td>
<td>100 MHz and above</td>
<td>500 MHz or more</td>
</tr>
</tbody>
</table>
<p>A handy check for digital work: rise time is about 0.35 ÷ bandwidth. A 100 MHz scope sees edges down to about 3.5 ns, which matches the &le;3.5 ns on the <a href="/product/uni-t-utd2102cex-digital-storage-oscilloscope-100mhz-2-channel">UNI-T UTD2102CEX+</a> listing.</p>
<h3>2. Sample rate</h3>
<p>Sample rate sets how many points the scope captures each second. Aim for at least 2.5 to 5 times the bandwidth. A 100 MHz scope at 1 GSa/s has ten times, which is plenty.</p>
<p>Read the fine print, because the rate is often shared between channels. The Hantek DSO2C10 does 1 GSa/s on one channel and 500 MSa/s on two. The <a href="/product/hantek-2c42-handheld-oscilloscope-40-mhz-2-channel">Hantek 2C42</a> handheld does 250 MSa/s on one channel and 125 MSa/s on two.</p>
<h3>3. Memory depth</h3>
<p>This is the spec buyers skip and later wish they hadn't. Time captured = memory depth ÷ sample rate. It shows why a pricier scope with the same bandwidth can be worth it:</p>
<table>
<thead>
<tr>
<th>Memory depth</th>
<th>Time captured at 1 GSa/s</th>
<th>Example</th>
</tr>
</thead>
<tbody>
<tr>
<td>10 kpts</td>
<td>10 µs</td>
<td><a href="/product/owon-sds1102-digital-oscilloscope-with-function-generator">OWON SDS1102+</a></td>
</tr>
<tr>
<td>64 kpts</td>
<td>64 µs</td>
<td><a href="/product/uni-t-utd2102cex-digital-storage-oscilloscope-100mhz-2-channel">UNI-T UTD2102CEX+</a></td>
</tr>
<tr>
<td>56 Mpts</td>
<td>56 ms</td>
<td><a href="/product/uni-t-upo1102-100-mhz-2ch-digital-storage-oscilloscope">UNI-T UPO1102</a></td>
</tr>
</tbody>
</table>
<p>With shallow memory, a scope has to slow its sample rate on long captures, and fast details disappear. If you're hunting a rare glitch across a long serial frame, depth matters more than extra bandwidth.</p>
<h3>4. Channels</h3>
<p>Two channels cover most work, such as an input against an output. Four help when you watch several signals together, such as a three-phase inverter's gate drives. Check how much sample rate each channel keeps when all are on.</p>
<h3>5. Vertical resolution</h3>
<p>Most scopes are 8-bit, which gives 256 levels. A 12-bit scope gives 4,096, so it shows small detail on top of a large signal, such as ripple on a power rail. The <a href="/product/owon-ads812a-12bits-digital-oscilloscope-100-mhz-2-channel">OWON ADS812A</a> and <a href="/product/rigol-dho804-oscilloscope-70-mhz-4-channels">Rigol DHO804</a> are 12-bit models.</p>
<h3>6. Waveform capture rate</h3>
<p>This is how many waveforms a scope draws each second. A higher rate makes rare glitches more likely to show up. Listings range from about 5,000 wfms/s on the UTD2102CEX+ to 1,000,000 wfms/s on the Rigol DHO804.</p>
<h3>7. Probes and extras</h3>
<p>A scope is only as good as its probe. A 10&times; probe has lighter loading on the circuit than a 1&times; setting, so it's the normal choice. A probe also has its own bandwidth rating, so check that it matches the scope. See our <a href="/category/test-probes-leads">test probes and leads</a>.</p>
<p>Useful extras include a built-in signal generator, as on the <a href="/product/hantek-dso2d10-oscilloscope-100mhz-2-ch">Hantek DSO2D10</a>, and serial bus decoding. If you often need a separate source, see our <a href="/category/function-generator">function generators</a> and <a href="/category/power-supply">power supplies</a>.</p>

<h2 id="best">4. Best oscilloscopes in India 2026</h2>
<p>These ten models cover most jobs, listed from lowest to highest price. Prices are ex-GST; add 18% for the invoice price.</p>
<table>
<thead>
<tr>
<th>Model</th>
<th>Image</th>
<th>Bandwidth</th>
<th>Channels</th>
<th>Sample rate</th>
<th>Price (+ GST)</th>
</tr>
</thead>
<tbody>
<tr>
<td><a href="/product/fnirsi-dso152-oscilloscope">FNIRSI DSO152</a></td>
<td><a title="FNIRSI DSO152 mini oscilloscope" href="/product/fnirsi-dso152-oscilloscope"><img title="FNIRSI DSO152 mini oscilloscope" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603934733-657-img1.jpg" alt="FNIRSI DSO152 mini oscilloscope" width="80" height="80"></a></td>
<td>200 kHz</td>
<td>1</td>
<td>2.5 MSa/s</td>
<td>₹2,343</td>
</tr>
<tr>
<td><a href="/product/hantek-6022be-pc-usb-oscilloscope">Hantek 6022BE</a></td>
<td><a title="Hantek 6022BE USB oscilloscope" href="/product/hantek-6022be-pc-usb-oscilloscope"><img title="Hantek 6022BE USB oscilloscope" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603810338-843-img1.jpg" alt="Hantek 6022BE USB oscilloscope" width="80" height="80"></a></td>
<td>20 MHz</td>
<td>2</td>
<td>48 MSa/s</td>
<td>₹6,230</td>
</tr>
<tr>
<td><a href="/product/hantek-2c42-handheld-oscilloscope-40-mhz-2-channel">Hantek 2C42</a></td>
<td><a title="Hantek 2C42 handheld oscilloscope" href="/product/hantek-2c42-handheld-oscilloscope-40-mhz-2-channel"><img title="Hantek 2C42 handheld oscilloscope" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603796838-415-img1.jpg" alt="Hantek 2C42 handheld oscilloscope" width="80" height="80"></a></td>
<td>40 MHz</td>
<td>2 + DMM</td>
<td>250 MSa/s</td>
<td>₹7,337</td>
</tr>
<tr>
<td><a href="/product/hantek-2d72-handheld-oscilloscope">Hantek 2D72</a></td>
<td><a title="Hantek 2D72 handheld oscilloscope" href="/product/hantek-2d72-handheld-oscilloscope"><img title="Hantek 2D72 handheld oscilloscope" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603857078-157-img1.jpg" alt="Hantek 2D72 handheld oscilloscope" width="80" height="80"></a></td>
<td>70 MHz</td>
<td>2 + DMM + AWG</td>
<td>250 MSa/s</td>
<td>₹9,116</td>
</tr>
<tr>
<td><a href="/product/owon-sds1102-digital-oscilloscope-with-function-generator">OWON SDS1102+</a></td>
<td><a title="OWON SDS1102+ oscilloscope" href="/product/owon-sds1102-digital-oscilloscope-with-function-generator"><img title="OWON SDS1102+ oscilloscope" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603808704-545-img1.jpg" alt="OWON SDS1102+ oscilloscope" width="80" height="80"></a></td>
<td>100 MHz</td>
<td>2</td>
<td>1 GSa/s</td>
<td>₹17,436</td>
</tr>
<tr>
<td><a href="/product/hantek-dso2c10-oscilloscope-100-mhz-2-channel-promo-2-probes">Hantek DSO2C10</a></td>
<td><a title="Hantek DSO2C10 oscilloscope" href="/product/hantek-dso2c10-oscilloscope-100-mhz-2-channel-promo-2-probes"><img title="Hantek DSO2C10 oscilloscope" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603943414-151-img1.jpg" alt="Hantek DSO2C10 oscilloscope" width="80" height="80"></a></td>
<td>100 MHz</td>
<td>2</td>
<td>1 GSa/s</td>
<td>₹17,634</td>
</tr>
<tr>
<td><a href="/product/uni-t-utd2102cex-digital-storage-oscilloscope-100mhz-2-channel">UNI-T UTD2102CEX+</a></td>
<td><a title="UNI-T UTD2102CEX+ oscilloscope" href="/product/uni-t-utd2102cex-digital-storage-oscilloscope-100mhz-2-channel"><img title="UNI-T UTD2102CEX+ oscilloscope" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603715554-340-img1.png" alt="UNI-T UTD2102CEX+ oscilloscope" width="80" height="80"></a></td>
<td>100 MHz</td>
<td>2</td>
<td>1 GSa/s</td>
<td>₹23,299</td>
</tr>
<tr>
<td><a href="/product/owon-ads812a-12bits-digital-oscilloscope-100-mhz-2-channel">OWON ADS812A</a></td>
<td><a title="OWON ADS812A 12-bit oscilloscope" href="/product/owon-ads812a-12bits-digital-oscilloscope-100-mhz-2-channel"><img title="OWON ADS812A 12-bit oscilloscope" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603774490-184-img1.png" alt="OWON ADS812A 12-bit oscilloscope" width="80" height="80"></a></td>
<td>100 MHz</td>
<td>2</td>
<td>1.25 GSa/s</td>
<td>₹33,771</td>
</tr>
<tr>
<td><a href="/product/uni-t-upo1102-100-mhz-2ch-digital-storage-oscilloscope">UNI-T UPO1102</a></td>
<td><a title="UNI-T UPO1102 oscilloscope" href="/product/uni-t-upo1102-100-mhz-2ch-digital-storage-oscilloscope"><img title="UNI-T UPO1102 oscilloscope" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603918692-399-img1.jpg" alt="UNI-T UPO1102 oscilloscope" width="80" height="80"></a></td>
<td>100 MHz</td>
<td>2</td>
<td>1 GSa/s</td>
<td>₹35,190</td>
</tr>
<tr>
<td><a href="/product/rigol-dho804-oscilloscope-70-mhz-4-channels">Rigol DHO804</a></td>
<td><a title="Rigol DHO804 oscilloscope" href="/product/rigol-dho804-oscilloscope-70-mhz-4-channels"><img title="Rigol DHO804 oscilloscope" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603933268-991-img1.jpg" alt="Rigol DHO804 oscilloscope" width="80" height="80"></a></td>
<td>70 MHz</td>
<td>4</td>
<td>1.25 GSa/s</td>
<td>₹44,531</td>
</tr>
</tbody>
</table>
<p><a href="/category/oscilloscope" style="background:#0A3D62;color:#ffffff;padding:12px 24px;border-radius:8px;font-weight:600;">See all oscilloscopes and live prices &rarr;</a></p>
<h3>Hantek 6022BE: best low-cost starter</h3>
<p><a title="Hantek 6022BE USB PC oscilloscope" href="/product/hantek-6022be-pc-usb-oscilloscope"><img title="Hantek 6022BE USB PC oscilloscope" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603810338-843-img1.jpg" sizes="(max-width: 768px) 90vw, 420px" alt="Hantek 6022BE USB PC oscilloscope" width="420" height="420"></a></p>
<p><em>Hantek 6022BE (₹6,230 + GST): 20 MHz, 2 channels, runs on a PC.</em></p>
<p>The <a href="/product/hantek-6022be-pc-usb-oscilloscope">6022BE</a> plugs into a PC over USB and gives 2 channels, 20 MHz and 48 MSa/s at 8 bits. If you already own a laptop, it's one of the lowest-priced 2-channel scopes in the category. <strong>Best for:</strong> students, Arduino projects and audio work.</p>
<h3>Hantek 2D72: best handheld under ₹10,000</h3>
<p>The <a href="/product/hantek-2d72-handheld-oscilloscope">2D72</a> puts a 70 MHz, 2-channel scope, a multimeter and a waveform generator in one battery-powered body, with 250 MSa/s on one channel. If you don't need the generator, the 40 MHz <a href="/product/hantek-2c42-handheld-oscilloscope-40-mhz-2-channel">2C42</a> costs ₹7,337 + GST. <strong>Best for:</strong> field engineers, inverter and UPS repair, and vehicle electronics.</p>
<h3>OWON SDS1102+: best value 100 MHz benchtop</h3>
<p>The <a href="/product/owon-sds1102-digital-oscilloscope-with-function-generator">SDS1102+</a> gives 100 MHz, 2 channels, 1 GS/s and a 7-inch screen, with a function generator named in the listing title. The trade-off is a 10K record length, so it isn't the one for long captures. <strong>Best for:</strong> repair benches, colleges and small labs.</p>
<h3>UNI-T UPO1102: best for deep memory</h3>
<p><a title="UNI-T UPO1102 100 MHz digital oscilloscope" href="/product/uni-t-upo1102-100-mhz-2ch-digital-storage-oscilloscope"><img title="UNI-T UPO1102 100 MHz digital oscilloscope" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603918692-399-img1.jpg" sizes="(max-width: 768px) 90vw, 420px" alt="UNI-T UPO1102 100 MHz digital oscilloscope" width="420" height="420"></a></p>
<p><em>UNI-T UPO1102 (₹35,190 + GST): 100 MHz with 56 Mpts of memory.</em></p>
<p>The <a href="/product/uni-t-upo1102-100-mhz-2ch-digital-storage-oscilloscope">UPO1102</a> has the same headline 100 MHz and 1 GSa/s as much cheaper scopes, but 56 Mpts of memory. That lets it hold 56 ms at full speed against 64 µs on a 64 kpts model. <strong>Best for:</strong> debugging serial data and catching rare faults.</p>
<h3>OWON ADS812A: best 2-channel 12-bit pick</h3>
<p>The <a href="/product/owon-ads812a-12bits-digital-oscilloscope-100-mhz-2-channel">ADS812A</a> is a 12-bit, 100 MHz, 2-channel scope at 1.25 GSa/s on one channel and 625 MSa/s on two. <strong>Best for:</strong> power supply ripple, sensor signals and audio design.</p>
<h3>Rigol DHO804: best 4-channel 12-bit</h3>
<p><a title="Rigol DHO804 70 MHz 4 channel 12-bit oscilloscope" href="/product/rigol-dho804-oscilloscope-70-mhz-4-channels"><img title="Rigol DHO804 70 MHz 4 channel 12-bit oscilloscope" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788603933268-991-img1.jpg" sizes="(max-width: 768px) 90vw, 420px" alt="Rigol DHO804 70 MHz 4 channel 12-bit oscilloscope" width="420" height="419"></a></p>
<p><em>Rigol DHO804 (₹44,531 + GST): 4 channels, 12-bit, 1,000,000 wfms/s.</em></p>
<p>The <a href="/product/rigol-dho804-oscilloscope-70-mhz-4-channels">DHO804</a> pairs 4 channels with 12-bit resolution and a capture rate of 1,000,000 wfms/s. For more bandwidth, the <a href="/product/rigol-dho814-oscilloscope-100-mhz-4-channel">DHO814</a> reaches 100 MHz at ₹52,651 + GST. <strong>Best for:</strong> motor drives, three-phase inverters and multi-rail power design.</p>

<h2 id="price">5. Oscilloscope price in India</h2>
<p>Oscilloscopes on Optima Connect run from ₹2,343 to ₹3,45,690 + GST. Here's what each budget buys, based on all 99 oscilloscopes listed in October 2026:</p>
<table>
<thead>
<tr>
<th>Price (+ GST)</th>
<th>Models</th>
<th>What you get</th>
<th>Examples</th>
</tr>
</thead>
<tbody>
<tr>
<td>Under ₹10,000</td>
<td>14</td>
<td>Mini, USB and handheld scopes</td>
<td><a href="/product/fnirsi-dso152-oscilloscope">FNIRSI DSO152</a> (₹2,343), <a href="/product/hantek-2d72-handheld-oscilloscope">Hantek 2D72</a> (₹9,116)</td>
</tr>
<tr>
<td>₹10,000&ndash;₹20,000</td>
<td>17</td>
<td>Entry benchtops and handhelds, mostly 40&ndash;120 MHz</td>
<td><a href="/product/owon-sds1102-digital-oscilloscope-with-function-generator">OWON SDS1102+</a> (₹17,436), <a href="/product/hantek-dso2d10-oscilloscope-100mhz-2-ch">Hantek DSO2D10</a> (₹19,733)</td>
</tr>
<tr>
<td>₹20,000&ndash;₹40,000</td>
<td>26</td>
<td>Mostly 100&ndash;350 MHz, deeper memory, first 12-bit models</td>
<td><a href="/product/uni-t-utd2102cex-digital-storage-oscilloscope-100mhz-2-channel">UNI-T UTD2102CEX+</a> (₹23,299), <a href="/product/uni-t-upo1102-100-mhz-2ch-digital-storage-oscilloscope">UNI-T UPO1102</a> (₹35,190)</td>
</tr>
<tr>
<td>₹40,000&ndash;₹1,00,000</td>
<td>28</td>
<td>4-channel 12-bit, phosphor and mixed signal models</td>
<td><a href="/product/rigol-dho804-oscilloscope-70-mhz-4-channels">Rigol DHO804</a> (₹44,531), <a href="/product/uni-t-mso1154hd-150-mhz-4-channel-12-bit-mixed-signal-oscilloscope">UNI-T MSO1154HD</a> (₹86,048)</td>
</tr>
<tr>
<td>Above ₹1,00,000</td>
<td>14</td>
<td>Phosphor, mixed signal and 300&ndash;500 MHz lab scopes</td>
<td><a href="/product/owon-ads3504a-500mhz-4ch-12-bit-digital-oscilloscope">OWON ADS3504A</a> (₹1,92,556), <a href="/product/uni-t-mso5054hd-12-bit-500mhz-4ch-mixed-signal-oscilloscope">UNI-T MSO5054HD</a> (₹3,45,690)</td>
</tr>
</tbody>
</table>
<p><strong>Price with GST:</strong> listed prices are ex-GST. Add 18% for the invoice price, so a ₹17,436 scope costs about ₹20,574. Registered businesses can claim the GST as input tax credit.</p>
<p><strong>100 MHz oscilloscope price:</strong> 100 MHz models start at ₹11,865 + GST for the <a href="/product/fnirsi-1014d-digital-storage-oscilloscope-2-channel-100-mhz">FNIRSI 1014D</a>. The <a href="/product/htc-instruments-dso-10100s-digital-storage-oscilloscope-2-channel-100-mhz">HTC DSO-10100S</a> costs ₹14,554 + GST and the <a href="/product/owon-sds1102-digital-oscilloscope-with-function-generator">OWON SDS1102+</a> costs ₹17,436 + GST.</p>

<h2 id="brands">6. Oscilloscope brands in India</h2>
<table>
<thead>
<tr>
<th>Brand</th>
<th>Listings</th>
<th>From (+ GST)</th>
<th>Known for</th>
</tr>
</thead>
<tbody>
<tr>
<td><a href="/brand/uni-t">UNI-T</a></td>
<td>35</td>
<td>₹18,524</td>
<td>Wide range from entry DSOs to 12-bit MSOs</td>
</tr>
<tr>
<td><a href="/brand/owon">OWON</a></td>
<td>25</td>
<td>₹4,571</td>
<td>Value benchtops, handhelds, 12-bit ADS models</td>
</tr>
<tr>
<td><a href="/brand/hantek">Hantek</a></td>
<td>22</td>
<td>₹6,230</td>
<td>USB scopes, handheld 3-in-1s, DSO2000 series</td>
</tr>
<tr>
<td><a href="/brand/fnirsi">FNIRSI</a></td>
<td>11</td>
<td>₹2,343</td>
<td>Mini and tablet scopes for hobby and repair work</td>
</tr>
<tr>
<td><a href="/brand/rigol">Rigol</a></td>
<td>4</td>
<td>₹44,531</td>
<td>12-bit DHO800 series</td>
</tr>
<tr>
<td><a href="/brand/htc-instruments">HTC Instruments</a></td>
<td>2</td>
<td>₹14,554</td>
<td>50 MHz and 100 MHz benchtops</td>
</tr>
</tbody>
</table>

<h2 id="which">7. Which oscilloscope should you buy?</h2>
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
<td>Students and hobby electronics</td>
<td><a href="/product/hantek-6022be-pc-usb-oscilloscope">Hantek 6022BE</a> (₹6,230)</td>
<td>Low cost, 2 channels, uses your laptop</td>
</tr>
<tr>
<td>Audio and basic learning</td>
<td><a href="/product/fnirsi-dso152-oscilloscope">FNIRSI DSO152</a> (₹2,343)</td>
<td>Small, simple, 200 kHz</td>
</tr>
<tr>
<td>Field service, inverter and UPS repair</td>
<td><a href="/product/hantek-2d72-handheld-oscilloscope">Hantek 2D72</a> (₹9,116)</td>
<td>Battery, scope and DMM</td>
</tr>
<tr>
<td>Repair bench, college lab</td>
<td><a href="/product/owon-sds1102-digital-oscilloscope-with-function-generator">OWON SDS1102+</a> (₹17,436) or <a href="/product/uni-t-utd2102cex-digital-storage-oscilloscope-100mhz-2-channel">UNI-T UTD2102CEX+</a> (₹23,299)</td>
<td>100 MHz, 1 GSa/s</td>
</tr>
<tr>
<td>Bench needing a signal source</td>
<td><a href="/product/hantek-dso2d10-oscilloscope-100mhz-2-ch">Hantek DSO2D10</a> (₹19,733)</td>
<td>Built-in waveform generator</td>
</tr>
<tr>
<td>Embedded firmware debugging</td>
<td><a href="/product/uni-t-upo1102-100-mhz-2ch-digital-storage-oscilloscope">UNI-T UPO1102</a> (₹35,190)</td>
<td>56 Mpts memory</td>
</tr>
<tr>
<td>Power supply design</td>
<td><a href="/product/owon-ads812a-12bits-digital-oscilloscope-100-mhz-2-channel">OWON ADS812A</a> (₹33,771)</td>
<td>12-bit for ripple</td>
</tr>
<tr>
<td>Motor drives, three-phase work</td>
<td><a href="/product/rigol-dho804-oscilloscope-70-mhz-4-channels">Rigol DHO804</a> (₹44,531)</td>
<td>4 channels, 12-bit</td>
</tr>
<tr>
<td>Mixed analogue and digital design</td>
<td><a href="/product/uni-t-mso1154hd-150-mhz-4-channel-12-bit-mixed-signal-oscilloscope">UNI-T MSO1154HD</a> (₹86,048)</td>
<td>4 channels, optional 16 digital</td>
</tr>
</tbody>
</table>
<p>All prices above are + GST.</p>

<h2 id="use">8. How to use an oscilloscope safely</h2>
<h3>The mistake that destroys scopes</h3>
<p>On a mains-powered benchtop scope, the probe's ground clip is connected to earth through the scope. If you clip it to a point that isn't at earth potential, such as the live side of a mains circuit or an SMPS primary, you create a short circuit through the probe. Sparks, burned tracks and a damaged scope follow.</p>
<p>For mains and SMPS primary work, use a high-voltage differential probe or an isolated instrument, and power the circuit through an isolation transformer where you can. Don't defeat the scope's earth to make it float. That leaves the metal parts of the scope live.</p>
<h3>Getting a clean measurement</h3>
<ol>
<li><strong>Compensate the probe.</strong> Connect it to the scope's test signal and trim until the square wave has flat tops.</li>
<li><strong>Set the probe ratio.</strong> Match the 1&times; or 10&times; setting on the probe and in the channel menu, or your voltages will be off by ten.</li>
<li><strong>Keep the ground lead short.</strong> A long ground lead adds ringing that isn't really in your circuit.</li>
<li><strong>Use Auto, then refine.</strong> Set the volts per division and time per division so the signal fills most of the screen.</li>
<li><strong>Set the trigger.</strong> A stable trigger stops the trace from drifting. Use normal mode to catch a one-off event.</li>
<li><strong>Check the input rating.</strong> Stay within the limit printed by the input, and remember that the limit changes with a 10&times; probe.</li>
</ol>
<p>Before you connect to a panel, prove the circuit's state with a proper tester; our <a href="/blog/electrical-tester-types-and-price-guide">electrical tester guide</a> explains which one to use.</p>

<h2 id="buy">9. Buy oscilloscopes online on Optima Connect</h2>
<p>Every model in this guide is listed on the <a href="/category/oscilloscope">oscilloscope category page</a> with a GST invoice and pan-India delivery from verified sellers. Shop by brand on the <a href="/brand/uni-t">UNI-T</a>, <a href="/brand/owon">OWON</a>, <a href="/brand/hantek">Hantek</a>, <a href="/brand/rigol">Rigol</a> and <a href="/brand/fnirsi">FNIRSI</a> pages, or complete your bench with:</p>
<ul>
<li><a href="/category/function-generator">Function generators</a> to inject test signals</li>
<li><a href="/category/power-supply">Power supplies</a> to run the circuit under test</li>
<li><a href="/category/test-probes-leads">Test probes and leads</a> rated for your work</li>
<li><a href="/category/spectrum-analyzer">Spectrum analyzers</a> for RF work</li>
<li><a href="/category/multimeter">Digital multimeters</a> for accurate DC readings</li>
</ul>
<p>Buying for a lab or a college? <a href="/bulk-order">Place a bulk order</a> or <a href="/request-quote">request a quote</a>.</p>
<p><a href="/category/oscilloscope" style="background:#0A3D62;color:#ffffff;padding:12px 24px;border-radius:8px;font-weight:600;">Shop oscilloscopes &rarr;</a></p>

<h2 id="faq">10. Oscilloscope FAQs</h2>
<h3>What is an oscilloscope used for?</h3>
<p>An oscilloscope shows how a voltage changes over time. It is used to check waveforms, ripple, noise, PWM, data signals and faults in electronics, power supplies, motor drives and vehicles.</p>
<h3>What is the price of an oscilloscope in India?</h3>
<p>On Optima Connect, oscilloscopes cost ₹2,343 to ₹3,45,690 + GST. Handheld and USB models start under ₹10,000 + GST, and 100 MHz models start at ₹11,865 + GST.</p>
<h3>How much bandwidth do I need in an oscilloscope?</h3>
<p>Buy at least 5 times the highest frequency you need to measure. For most electronics work, 100 MHz is a good choice. Audio and slow signals can use 20 to 50 MHz.</p>
<h3>What is the difference between bandwidth and sample rate?</h3>
<p>Bandwidth is the highest frequency the input can pass accurately. Sample rate is how many points the scope captures each second. Aim for a sample rate of at least 2.5 to 5 times the bandwidth.</p>
<h3>What does a 10&times; probe do?</h3>
<p>A 10&times; probe divides the signal by ten and loads the circuit less than a 1&times; setting. It suits most work and extends the voltage you can measure. Set the same ratio in the scope menu.</p>
<h3>Can I measure mains voltage with an oscilloscope?</h3>
<p>Only with the right accessories. Use a high-voltage differential probe or an isolated instrument. Never clip a standard probe ground to a live point on a mains-powered benchtop scope, because that ground is connected to earth.</p>
<h3>Is a handheld oscilloscope better than a benchtop?</h3>
<p>A handheld suits field work because it runs on a battery and often includes a multimeter. A benchtop has a bigger screen and, usually, more features for the money. Choose by where you do most of your work.</p>
<h3>Is a 12-bit oscilloscope worth it?</h3>
<p>It is worth it when you measure small signals on top of larger ones, such as power rail ripple or sensor outputs. A 12-bit scope has 4,096 levels against 256 on an 8-bit scope. For general digital work, 8-bit is enough.</p>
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
