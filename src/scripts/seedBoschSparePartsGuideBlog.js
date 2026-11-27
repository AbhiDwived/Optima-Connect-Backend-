const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const uri = process.env.DATABASE_URL;
if (!uri) {
  console.error('DATABASE_URL is not set in .env');
  process.exit(1);
}

const GUIDE_SLUG = 'bosch-spare-parts-guide-india';

const GUIDE_DATA = {
  title: 'Bosch Spare Parts in India 2026: How to Find the Right Part',
  slug: GUIDE_SLUG,
  // Slugifies to "bosch-spare-parts", which drives the Recommended Equipment block and the Browse All link
  category: 'Bosch Spare Parts',
  author: 'Optima Connect Technical Team',
  status: 'published',
  excerpt:
    'How to find the right Bosch spare part in India: your 10-digit number, what wears out, batteries and chargers, repair or replace, from ₹1,454 + GST.',
  featuredImage: 'https://d1byysqtn3kc9d.cloudfront.net/blog/bosch-spare-parts-guide-india-316b8cbfad3f.webp',
  tags: [
    'Bosch spare parts',
    'Bosch spare parts India',
    'Bosch battery',
    'Bosch charger',
    'GBA 18V battery',
    'GBA 12V battery',
    'GAL 18V-40',
    'AL 1860 CV',
    'Bosch field coil',
    'Bosch carbon brush',
    'Bosch armature',
    'Bosch power tool repair',
    'Bosch tool part number',
    'GCO 220 spare parts'
  ],
  faqList: [
    {
      question: 'How do I find the part number for a Bosch power tool?',
      answer:
        'Look for the 10-digit article number on the tool\'s nameplate. Bosch asks for this number in all spare parts orders. Use it to find the exploded view for your tool, which gives the number of each part.'
    },
    {
      question: 'Where can I buy Bosch spare parts in India?',
      answer:
        'Optima Connect lists Bosch batteries, chargers and a GCO 220 field coil in its Bosch spare parts category. For parts not listed, send your 10-digit number through a quote request, or contact an authorised Bosch service centre.'
    },
    {
      question: 'Which battery fits my Bosch cordless tool?',
      answer:
        'Match the voltage. 12 V tools take GBA 12V packs and 18 V tools take GBA 18V packs. The tool name usually shows the voltage, such as GRO 12V-35 or GDS 18V-200.'
    },
    {
      question: 'Can I use an 18V charger on a 12V Bosch battery?',
      answer:
        'No. Use a charger rated for your battery. The GAL 12V-20 is the 12 V charger here, and the GAL 18V-40 and AL 1860 CV are rated for 14.4 to 18 V packs.'
    },
    {
      question: 'How do I know if my Bosch carbon brushes are worn?',
      answer:
        'Common signs are heavy sparking, loss of power and a tool that cuts in and out. Brushes are a low-cost fix, so check them before you suspect the armature or the field coil.'
    },
    {
      question: 'What is the price of a Bosch 18V battery in India?',
      answer:
        'On Optima Connect, the GBA 18V 2.0Ah costs ₹2,815 + GST and the GBA 18V 4.0Ah costs ₹3,947 + GST.'
    },
    {
      question: 'Should I repair or replace my Bosch tool?',
      answer:
        'Add the cost of the part and the labour. If it is more than about half the price of a new tool, replacing usually makes more sense. Worn brushes and a dead battery are almost always worth fixing.'
    }
  ],
  content: `
<p>Your Bosch drill or cut-off machine has stopped, and the tool is worth saving. The hard part isn't paying for a spare. It's working out which part fits, because Bosch makes many versions of similar-looking tools, and a part that fits one model won't always fit its neighbour on the shelf.</p>
<p>This guide shows how to find your exact part number, which parts usually wear out and what the symptoms look like, how Bosch batteries and chargers match up, and when a repair is worth it. It also covers what's available in Optima Connect's <a href="/category/bosch-spare-parts">Bosch spare parts category</a>. That category currently lists 6 products: 5 battery and charger items and one field coil, from ₹1,454 to ₹7,797 + GST. Prices are ex-GST as shown on the site in October 2026.</p>
<table>
<tbody>
<tr>
<td>
<p><strong>Short answer:</strong> Start with the 10-digit number on your tool's nameplate, and quote it for every spare part. Bosch's exploded views show which part you need. For batteries, match the voltage: GBA 12V packs for 12 V tools and GBA 18V packs for 18 V tools. Charge each on a charger rated for that voltage.</p>
</td>
</tr>
</tbody>
</table>
<div class="mce-toc">
<h2>In this guide</h2>
<ul>
<li><a href="#number">1. Step 1: find your Bosch tool's 10-digit number</a></li>
<li><a href="#parts">2. Which Bosch parts wear out?</a></li>
<li><a href="#batteries">3. Bosch batteries and chargers: what fits what</a></li>
<li><a href="#repair">4. Repair or replace?</a></li>
<li><a href="#genuine">5. How to spot genuine Bosch parts</a></li>
<li><a href="#service">6. When to use Bosch service</a></li>
<li><a href="#buy">7. Buy Bosch spare parts online on Optima Connect</a></li>
<li><a href="#faq">8. Bosch spare parts FAQs</a></li>
</ul>
</div>

<h2 id="number">1. Step 1: find your Bosch tool's 10-digit number</h2>
<p>Bosch's own manuals ask for one thing in every spare parts order: the <strong>10-digit article number on the tool's nameplate</strong>. The model name alone isn't enough, since one name can cover more than one version.</p>
<ol>
<li><strong>Find the nameplate.</strong> It's a label or a moulded plate on the body of the tool, usually with the rated watts and voltage.</li>
<li><strong>Copy all 10 digits.</strong> Take a phone photo of the plate as well, because old labels wear off.</li>
<li><strong>Look up the exploded view.</strong> Bosch provides exploded drawings and spare parts information through its power tools website. Each part in the drawing has its own number.</li>
<li><strong>Quote both numbers when you order:</strong> the tool's 10-digit number and the part you need.</li>
</ol>
<p>Can't read the nameplate? Tell the seller the model name, voltage, wattage and, if you can, send a photo of the tool and the old part. It's slower, but it avoids a wrong order.</p>

<h2 id="parts">2. Which Bosch parts wear out?</h2>
<p>These are the usual suspects on corded tools. The symptoms are a starting point. Have a qualified technician confirm the fault before you buy, because several faults look alike.</p>
<table>
<thead>
<tr>
<th>Part</th>
<th>What it does</th>
<th>Common symptoms</th>
<th>What to do</th>
</tr>
</thead>
<tbody>
<tr>
<td>Carbon brushes</td>
<td>Carry current to the armature</td>
<td>Heavy sparking, tool cuts in and out, loses power</td>
<td>Replace as a pair; the cheapest repair</td>
</tr>
<tr>
<td>Armature</td>
<td>The rotating part of the motor</td>
<td>Burnt smell, heavy sparking even with new brushes, runs hot</td>
<td>Often expensive; compare with the price of a new tool</td>
</tr>
<tr>
<td>Field coil</td>
<td>The fixed winding around the armature</td>
<td>Burnt smell, weak or no power, discoloured windings</td>
<td>Replace with the exact part for your model</td>
</tr>
<tr>
<td>Switch</td>
<td>Controls power</td>
<td>Dead tool, or it works only in one position</td>
<td>Test before you replace the motor</td>
</tr>
<tr>
<td>Gears</td>
<td>Carry drive to the chuck or disc</td>
<td>Grinding noise, motor spins but output doesn't</td>
<td>Check grease and teeth</td>
</tr>
<tr>
<td>Bearings</td>
<td>Support the shaft</td>
<td>Rumbling noise, heat near the nose</td>
<td>Replace before they damage the armature</td>
</tr>
<tr>
<td>Chuck or disc flange</td>
<td>Holds the accessory</td>
<td>Bit slips, disc wobbles</td>
<td>Replace; never run a wobbling disc</td>
</tr>
<tr>
<td>Power cord</td>
<td>Feeds the tool</td>
<td>Tool cuts out when the cord moves, visible damage</td>
<td>Replace at once</td>
</tr>
<tr>
<td>Battery pack</td>
<td>Powers cordless tools</td>
<td>Short run time, won't hold charge</td>
<td>Test on a charger, then replace</td>
</tr>
</tbody>
</table>
<p>Start with the cheapest explanation. A tool that sparks and loses power often needs a set of brushes, so check those before you buy a motor part.</p>
<h3>Bosch Field GCO220</h3>
<p><a title="Bosch field coil for GCO 220 metal cut-off machine" href="/product/bosch-field-gco220"><img title="Bosch field coil for GCO 220 metal cut-off machine" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788604086171-318-img1.jpg" sizes="(max-width: 768px) 90vw, 420px" alt="Bosch field coil for GCO 220 metal cut-off machine" width="420" height="420"></a></p>
<p><em>The field is the fixed winding in the motor (Bosch Field GCO220, ₹1,608 + GST).</em></p>
<p>The <a href="/product/bosch-field-gco220">Bosch Field GCO220</a> is the one motor part in the category. As the name says, it's for the <a href="/product/bosch-gco-220-metal-cut-off-grinder">Bosch GCO 220 metal cut-off machine</a> (₹11,157 + GST), so check your nameplate before you order. A field at ₹1,608 is a sensible repair on a machine that costs ₹11,157 new.</p>

<h2 id="batteries">3. Bosch batteries and chargers: what fits what</h2>
<p>Bosch's Professional cordless tools run on 12 V and 18 V systems. The tool's name usually gives it away: <a href="/product/bosch-gro-12v-35-solo-professional-cordless-rotary-tool">GRO 12V-35</a> is a 12 V tool, and <a href="/product/bosch-gds-18v-200-cordless-impact-wrench">GDS 18V-200</a> and <a href="/product/bosch-gas-18v-1-cordless-vacuum-cleaner-solo">GAS 18V-1</a> are 18 V tools. Older names work the same way: the "120" in <a href="/product/bosch-gsr120-li-cordless-drill-driver-single-battery">GSR 120-LI</a> means 12 V, and the "180" in <a href="/product/bosch-gsr-180-li-cordless-drill-driver">GSR 180-LI</a> means 18 V.</p>
<table>
<thead>
<tr>
<th>Product</th>
<th>Voltage</th>
<th>Capacity</th>
<th>Charge current</th>
<th>Price (+ GST)</th>
</tr>
</thead>
<tbody>
<tr>
<td><a href="/product/bosch-battery-pack-gba-12v-20ah">Bosch GBA 12V 2.0Ah</a></td>
<td>12 V</td>
<td>2.0 Ah</td>
<td>&ndash;</td>
<td>₹1,875</td>
</tr>
<tr>
<td><a href="/product/bosch-gba-18v-20ah-professional-battery-pack">Bosch GBA 18V 2.0Ah</a></td>
<td>18 V</td>
<td>2.0 Ah</td>
<td>&ndash;</td>
<td>₹2,815</td>
</tr>
<tr>
<td><a href="/product/bosch-gba-18v-40ah-battery-pack">Bosch GBA 18V 4.0Ah</a></td>
<td>18 V</td>
<td>4.0 Ah</td>
<td>&ndash;</td>
<td>₹3,947</td>
</tr>
<tr>
<td><a href="/product/bosch-gal12v-20-professional-charger">Bosch GAL 12V-20</a></td>
<td>12 V</td>
<td>&ndash;</td>
<td>2 A</td>
<td>₹1,454</td>
</tr>
<tr>
<td><a href="/product/bosch-gal-18v-40-professional-charger">Bosch GAL 18V-40</a></td>
<td>14.4&ndash;18 V</td>
<td>&ndash;</td>
<td>4 A</td>
<td>₹2,550</td>
</tr>
<tr>
<td><a href="/product/bosch-al-1860-cv-professional-charger">Bosch AL 1860 CV</a></td>
<td>14.4&ndash;18 V</td>
<td>&ndash;</td>
<td>6 A</td>
<td>₹2,512</td>
</tr>
</tbody>
</table>
<p><a title="Bosch GBA 18V 4.0Ah Professional battery pack" href="/product/bosch-gba-18v-40ah-battery-pack"><img title="Bosch GBA 18V 4.0Ah Professional battery pack" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788604087218-749-img1.jpg" sizes="(max-width: 768px) 90vw, 420px" alt="Bosch GBA 18V 4.0Ah Professional battery pack" width="420" height="420"></a></p>
<p><em>A 4.0 Ah pack runs about twice as long as a 2.0 Ah pack (Bosch GBA 18V 4.0Ah, ₹3,947 + GST).</em></p>
<h3>2.0 Ah or 4.0 Ah?</h3>
<p>Capacity sets run time. A 4.0 Ah pack runs about twice as long as a 2.0 Ah pack on the same tool, but it's heavier. The listing gives 610 g for the GBA 18V 4.0Ah. Choose 4.0 Ah for grinders, impact wrenches and all-day work, and 2.0 Ah for light drilling, where weight matters more.</p>
<h3>How long does charging take?</h3>
<p>These times come from the product listings, and they're approximate:</p>
<table>
<thead>
<tr>
<th>Charger</th>
<th>2.0 Ah to 80% / 100%</th>
<th>4.0 Ah to 80% / 100%</th>
</tr>
</thead>
<tbody>
<tr>
<td><a href="/product/bosch-gal12v-20-professional-charger">GAL 12V-20</a> (12 V packs)</td>
<td>Full in about 65 min</td>
<td>&ndash;</td>
</tr>
<tr>
<td><a href="/product/bosch-gal-18v-40-professional-charger">GAL 18V-40</a></td>
<td>24 / 35 min</td>
<td>48 / 65 min</td>
</tr>
<tr>
<td><a href="/product/bosch-al-1860-cv-professional-charger">AL 1860 CV</a></td>
<td>15 / 35 min</td>
<td>30 / 40 min</td>
</tr>
</tbody>
</table>
<p>On a 4.0 Ah pack, the AL 1860 CV finishes about 25 minutes sooner. If your crew works on one battery set all day, that's the charger to buy. For a home or small workshop, the GAL 18V-40 is enough.</p>
<h3>Is the starter kit worth it?</h3>
<p><a title="Bosch starter kit with two GBA 18V 2.0Ah batteries and GAL 18V-40 charger" href="/product/bosch-starter-kit-2x-gba-18v-20ah-and-gal-18v-40-professional"><img title="Bosch starter kit with two GBA 18V 2.0Ah batteries and GAL 18V-40 charger" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788604067812-653-img1.jpg" sizes="(max-width: 768px) 90vw, 420px" alt="Bosch starter kit with two GBA 18V 2.0Ah batteries and GAL 18V-40 charger" width="420" height="420"></a></p>
<p><em>Two 18 V packs and a charger (Bosch Starter Kit, ₹7,797 + GST).</em></p>
<p>The <a href="/product/bosch-starter-kit-2x-gba-18v-20ah-and-gal-18v-40-professional">Bosch Starter Kit</a> has two GBA 18V 2.0Ah packs and a GAL 18V-40 charger for ₹7,797 + GST. Bought separately, the same items cost about ₹8,181 + GST, so the kit saves about ₹384. It suits anyone who bought a bare ("solo") 18 V tool such as the <a href="/product/bosch-gas-18v-1-cordless-vacuum-cleaner-solo">GAS 18V-1 Solo</a>.</p>
<h3>Getting more life from a battery</h3>
<ul>
<li>Don't store a pack fully empty, and don't leave it in a hot vehicle or in direct sun.</li>
<li>Charge it soon after use, once it has cooled down.</li>
<li>Use the charger that matches the pack.</li>
<li>Remember that battery packs are treated as consumables on some listings. Check the warranty line before you order.</li>
</ul>

<h2 id="repair">4. Repair or replace?</h2>
<p>Use the price of a new tool as your guide. Add the part and the labour, and compare. If the repair comes to more than about half the price of a new tool, replacing usually makes more sense, especially for small tools.</p>
<table>
<thead>
<tr>
<th>Situation</th>
<th>Usual choice</th>
</tr>
</thead>
<tbody>
<tr>
<td>Worn carbon brushes on any tool</td>
<td>Repair</td>
</tr>
<tr>
<td>Field coil on a machine such as the GCO 220</td>
<td>Repair if the rest of the machine is sound</td>
</tr>
<tr>
<td>Burnt armature on a low-cost drill or small grinder</td>
<td>Compare with a new tool first</td>
</tr>
<tr>
<td>Dead battery on a good cordless tool</td>
<td>Replace the battery</td>
</tr>
<tr>
<td>Cracked housing or a bent shaft</td>
<td>Usually replace</td>
</tr>
<tr>
<td>Tool still under warranty</td>
<td>Contact Bosch service first</td>
</tr>
</tbody>
</table>
<p>If a new tool makes more sense, see our <a href="/blog/drill-machine-buying-guide-bosch-vs-dewalt">Bosch vs DeWalt drill guide</a> or <a href="/blog/how-to-choose-the-right-power-tools-complete-buying-guide">power tools buying guide</a>, or the full <a href="/brand/bosch">Bosch range</a> of 252 products.</p>

<h2 id="genuine">5. How to spot genuine Bosch parts</h2>
<p>Duplicate parts are common in the local market, and they often look fine until they fail. Before you pay, check the following:</p>
<ul>
<li><strong>Part number:</strong> it should match the exploded view for your 10-digit tool number.</li>
<li><strong>Packaging:</strong> look for Bosch branding, the part number and clean print.</li>
<li><strong>Price:</strong> a part far below the usual price deserves a question.</li>
<li><strong>Bill:</strong> ask for a GST invoice, which you'll need for any return.</li>
<li><strong>Seller:</strong> buy from a seller who can answer questions about fitment.</li>
</ul>
<p>Always fit parts made for your model. A wrong motor part can run hot and damage the rest of the tool.</p>

<h2 id="service">6. When to use Bosch service</h2>
<p>If your tool is under warranty, contact Bosch's authorised service first, because opening it yourself may affect your cover. Bosch's manuals point to its website for current service addresses in India. Check there for the nearest centre, since older printed lists can be out of date.</p>
<p>Work on the motor, switch or wiring also needs someone competent with mains tools. Always unplug the tool first, and test it for safety after any repair.</p>

<h2 id="buy">7. Buy Bosch spare parts online on Optima Connect</h2>
<p>Here's everything currently listed in the <a href="/category/bosch-spare-parts">Bosch spare parts category</a>, plus two related items from the <a href="/category/battery">battery category</a>:</p>
<table>
<thead>
<tr>
<th>Product</th>
<th>Use</th>
<th>Price (+ GST)</th>
</tr>
</thead>
<tbody>
<tr>
<td><a title="Bosch GBA 12V 2.0Ah battery" href="/product/bosch-battery-pack-gba-12v-20ah"><img title="Bosch GBA 12V 2.0Ah battery" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788604082198-123-img1.jpg" alt="Bosch GBA 12V 2.0Ah battery" width="80" height="80"></a> <a href="/product/bosch-battery-pack-gba-12v-20ah">GBA 12V 2.0Ah</a></td>
<td>12 V tools</td>
<td>₹1,875</td>
</tr>
<tr>
<td><a title="Bosch GBA 18V 4.0Ah battery" href="/product/bosch-gba-18v-40ah-battery-pack"><img title="Bosch GBA 18V 4.0Ah battery" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788604087218-749-img1.jpg" alt="Bosch GBA 18V 4.0Ah battery" width="80" height="80"></a> <a href="/product/bosch-gba-18v-40ah-battery-pack">GBA 18V 4.0Ah</a></td>
<td>18 V tools</td>
<td>₹3,947</td>
</tr>
<tr>
<td><a title="Bosch AL 1860 CV charger" href="/product/bosch-al-1860-cv-professional-charger"><img title="Bosch AL 1860 CV charger" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788604084899-273-img1.jpg" alt="Bosch AL 1860 CV charger" width="80" height="80"></a> <a href="/product/bosch-al-1860-cv-professional-charger">AL 1860 CV</a></td>
<td>14.4&ndash;18 V fast charger</td>
<td>₹2,512</td>
</tr>
<tr>
<td><a title="Bosch Field GCO220" href="/product/bosch-field-gco220"><img title="Bosch Field GCO220" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788604086171-318-img1.jpg" alt="Bosch Field GCO220" width="80" height="80"></a> <a href="/product/bosch-field-gco220">Field GCO220</a></td>
<td>GCO 220 motor</td>
<td>₹1,608</td>
</tr>
<tr>
<td><a title="Bosch 18V starter kit" href="/product/bosch-starter-kit-2x-gba-18v-20ah-and-gal-18v-40-professional"><img title="Bosch 18V starter kit" src="https://d1byysqtn3kc9d.cloudfront.net/products/1788604067812-653-img1.jpg" alt="Bosch 18V starter kit" width="80" height="80"></a> <a href="/product/bosch-starter-kit-2x-gba-18v-20ah-and-gal-18v-40-professional">18V Starter Kit</a></td>
<td>Two packs and a charger</td>
<td>₹7,797</td>
</tr>
<tr>
<td><a href="/product/bosch-gal12v-20-professional-charger">GAL 12V-20</a></td>
<td>12 V charger</td>
<td>₹1,454</td>
</tr>
<tr>
<td><a href="/product/bosch-gal-18v-40-professional-charger">GAL 18V-40</a></td>
<td>14.4&ndash;18 V charger</td>
<td>₹2,550</td>
</tr>
<tr>
<td><a href="/product/bosch-gba-18v-20ah-professional-battery-pack">GBA 18V 2.0Ah</a></td>
<td>18 V tools</td>
<td>₹2,815</td>
</tr>
</tbody>
</table>
<p>We don't currently list carbon brushes, armatures or switches. If you need one, send your 10-digit tool number through <a href="/request-quote">request a quote</a> and we'll check availability. Prices above are ex-GST, and listings come with a GST invoice.</p>
<p>Also useful for Bosch owners:</p>
<ul>
<li><a href="/category/pressure-washer-accessories">Pressure washer accessories</a> for Bosch AQT nozzles and brushes</li>
<li><a href="/category/drilling-bits">Drilling bits</a> and <a href="/category/cutting-blades-accessories">cutting blades</a> for wear parts you replace often</li>
<li><a href="/category/tool-storage-organizer">Tool storage</a> to keep tools and batteries dry</li>
</ul>
<p><a href="/category/bosch-spare-parts" style="background:#0A3D62;color:#ffffff;padding:12px 24px;border-radius:8px;font-weight:600;">Shop Bosch spare parts &rarr;</a></p>

<h2 id="faq">8. Bosch spare parts FAQs</h2>
<h3>How do I find the part number for a Bosch power tool?</h3>
<p>Look for the 10-digit article number on the tool's nameplate. Bosch asks for this number in all spare parts orders. Use it to find the exploded view for your tool, which gives the number of each part.</p>
<h3>Where can I buy Bosch spare parts in India?</h3>
<p>Optima Connect lists Bosch batteries, chargers and a GCO 220 field coil in its <a href="/category/bosch-spare-parts">Bosch spare parts category</a>. For parts not listed, send your 10-digit number through a quote request, or contact an authorised Bosch service centre.</p>
<h3>Which battery fits my Bosch cordless tool?</h3>
<p>Match the voltage. 12 V tools take GBA 12V packs and 18 V tools take GBA 18V packs. The tool name usually shows the voltage, such as GRO 12V-35 or GDS 18V-200.</p>
<h3>Can I use an 18V charger on a 12V Bosch battery?</h3>
<p>No. Use a charger rated for your battery. The GAL 12V-20 is the 12 V charger here, and the GAL 18V-40 and AL 1860 CV are rated for 14.4 to 18 V packs.</p>
<h3>How do I know if my Bosch carbon brushes are worn?</h3>
<p>Common signs are heavy sparking, loss of power and a tool that cuts in and out. Brushes are a low-cost fix, so check them before you suspect the armature or the field coil.</p>
<h3>What is the price of a Bosch 18V battery in India?</h3>
<p>On Optima Connect, the <a href="/product/bosch-gba-18v-20ah-professional-battery-pack">GBA 18V 2.0Ah</a> costs ₹2,815 + GST and the <a href="/product/bosch-gba-18v-40ah-battery-pack">GBA 18V 4.0Ah</a> costs ₹3,947 + GST.</p>
<h3>Should I repair or replace my Bosch tool?</h3>
<p>Add the cost of the part and the labour. If it is more than about half the price of a new tool, replacing usually makes more sense. Worn brushes and a dead battery are almost always worth fixing.</p>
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
