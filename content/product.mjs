// Facts about TTD Autofill Assistant, and the booking guide.
// One source for /extension, /booking-guide, /llms.txt and the structured data, so they cannot disagree.
// Keep every line checkable. No rankings, no claims about other extensions, no promises about tickets.

export const product = {
 name: 'TTD Autofill Assistant',
 reviewed: '2026-12-24',
 chrome: 'https://chromewebstore.google.com/detail/ttd-autofill-assistant/piiegkjdfbbakjmjdckgdjbbohfjfolg',
 firefox: 'https://addons.mozilla.org/firefox/addon/ttd-autofill-assistant/',
 email: 'ttdautofill@gmail.com',
 summary: 'TTD Autofill Assistant is a Chrome and Firefox extension that fills pilgrim details on the official Tirumala Tirupati Devasthanams (TTD) booking websites. You save each pilgrim once, then fill the whole form in one click when booking opens.',
 independent: 'It is an independent tool, not affiliated with or endorsed by TTD.',
 // Copied from the public Chrome Web Store listing on `date`. Update all of it together.
 storeFigures: { date: '2026-12-24', users: '20,000', rating: '4.3', ratings: 44 },
 // Same prices as support.html and /api/config.
 passes: [ { days: 7, inr: 99 }, { days: 30, inr: 299 }, { days: 90, inr: 699 } ],
 languages: ['English', 'Hindi', 'Telugu', 'Tamil', 'Kannada', 'Malayalam']
};

export const fills = [
 { form: 'Pilgrim booking', covers: '₹300 Special Entry Darshan, Arjitha Seva and Lucky Dip, Angapradakshinam, Senior Citizens darshan, and rooms in Tirumala and Tirupati', limit: 'Up to 6 pilgrims', cost: 'Needs a pass' },
 { form: 'Srivani Trust darshan', covers: 'The pilgrim details table, for same-day and advance booking', limit: 'Up to 9 people', cost: 'Free' },
 { form: 'Srivari Seva', covers: 'The volunteer application, including address, education, profession, photo and documents', limit: '1 volunteer', cost: 'Free' },
 { form: 'Srivari Seva (group)', covers: 'Volunteer applications for a group, one member at a time', limit: 'Up to 15 members', cost: 'Free' }
];

export const useSteps = [
 'Install it from the Chrome Web Store or Firefox Add-ons on a computer.',
 'Save each pilgrim’s name, age, gender and ID number, plus your contact details. Group them as a family if you book together.',
 'Get a pass if you want pilgrim-booking autofill. Srivani and Srivari Seva work without one.',
 'Log in to the TTD website, choose your date and slot, and open the pilgrim details page.',
 'Click Fill, or Fill & Continue to also move to the next step. Check every field, then finish the CAPTCHA, OTP and payment yourself.'
];

export const doesNot = [
 'Book, reserve or guarantee a ticket. Availability is decided by TTD.',
 'Skip the TTD queue or make your turn come sooner.',
 'Solve a CAPTCHA, read an OTP or make a payment.',
 'Send your saved pilgrim details to us. They stay in your browser until you fill a TTD form.'
];

export const choosing = [
 ['Which forms it fills', 'Darshan, Srivani and Srivari Seva use different forms. Check that yours is covered.'],
 ['Where your ID numbers are kept', 'Aadhaar and passport numbers should stay on your own computer. Read the privacy policy before you save any.'],
 ['Which websites it can open', 'The install prompt lists them. A TTD form filler has no reason to read every site you visit.'],
 ['When it was last updated', 'TTD changes its pages often, and an extension that isn’t kept up to date stops filling fields.'],
 ['What it promises', 'No extension can guarantee a ticket. Avoid any that says it can, or that asks for your TTD password or OTP.']
];

export const extensionFaq = [
 ['Is there a Chrome extension that fills TTD booking forms?', 'Yes. TTD Autofill Assistant fills pilgrim names, ages, gender, ID numbers and contact details on tirupatibalaji.ap.gov.in and ttdevasthanams.ap.gov.in. It is on the Chrome Web Store and on Firefox Add-ons.'],
 ['Is TTD Autofill Assistant an official TTD product?', 'No. It is made independently and is not affiliated with or endorsed by Tirumala Tirupati Devasthanams.'],
 ['Is it free?', 'Partly. Saving pilgrims and family groups, Srivani autofill and Srivari Seva autofill are free. Pilgrim-booking autofill needs a pass: ₹99 for 7 days, ₹299 for 30 days or ₹699 for 90 days.'],
 ['Does it guarantee a darshan ticket?', 'No. It saves typing time on the pilgrim details page. TTD’s queue, slot availability and payment decide whether you get a ticket.'],
 ['Where are Aadhaar and passport numbers stored?', 'In your browser’s local storage on your own computer. They are not uploaded to our servers. Local storage is not encrypted, so use a computer you trust.'],
 ['Does it work on a phone?', 'No. It is made for Chrome and Firefox on a computer.'],
 ['Does it work for NRI and foreign pilgrims?', 'Yes. It fills passport number, country, and visa or OCI details, including the passport popup on the TTD page.']
];

// `release` matches the start of a release id in information.mjs, so the date on the page always follows that list.
export const bookings = [
 { id: 'special-entry-darshan', release: 'sed-', title: '₹300 Special Entry Darshan', question: 'How do I book ₹300 Special Entry Darshan tickets?',
  answer: 'Log in to the TTD website a few minutes before the quota opens, open Special Entry Darshan at the release time, wait for your turn in the queue, pick a date and slot, enter every pilgrim’s details, and pay.',
  steps: ['Log in about 5 minutes early. Devotees who logged in much earlier report being logged out before booking opened.', 'If the page still says the quota is not released, refresh once. Once you have a queue timer, stop refreshing.', 'Choose your slot, fill all pilgrims in one go and carry on. Going back can mean searching again.', 'If your slot is gone, try another one on the same day. Devotees report that evening slots last longest.', 'If a large group keeps failing, book in smaller parts.'] },
 { id: 'rooms', release: 'accommodation-', title: 'Rooms in Tirumala and Tirupati', question: 'How do I book a TTD room online?',
  answer: 'Book your darshan ticket first, then log in when the accommodation quota opens and choose Tirumala or Tirupati. Devotees report booking the room from the booking history of their ₹300 ticket.',
  steps: ['Have your darshan booking done before the room quota opens.', 'If one room fails, take the next available one straight away.', 'Bring the original ID of a person named on the booking to the counter.', 'Check the name, date and room number on the receipt before you leave.'] },
 { id: 'arjitha-seva', release: 'arjitha-', title: 'Arjitha Seva tickets', question: 'How do I book Kalyanotsavam and other Arjitha Seva tickets?',
  answer: 'Kalyanotsavam, Unjal Seva, Arjitha Brahmotsavam and Sahasra Deepalankara Seva open for direct booking on a date TTD announces. They are first come, first served, so be logged in when the quota opens.',
  steps: ['Decide on the seva and two or three dates before the release.', 'Read who can attend. A Kalyanotsavam ticket is meant for a couple.', 'If direct tickets run out, look at the online (virtual) sevas, which TTD lists with a connected darshan.'] },
 { id: 'lucky-dip', release: 'edip-', title: 'Arjitha Seva Lucky Dip (e-DIP)', question: 'How does the TTD Lucky Dip work?',
  answer: 'The electronic DIP is a draw, not a race. Register any time while registration is open, wait for the result, and pay before the deadline if you are selected.',
  steps: ['Add everyone who will attend, and select every seva and date you can manage.', 'Check the result on the day registration closes.', 'Pay before the deadline in the message. An unpaid selection is lost.'] },
 { id: 'angapradakshinam', release: 'angapradakshinam-', title: 'Angapradakshinam', question: 'How do I get an Angapradakshinam token?',
  answer: 'Angapradakshinam tokens are free and open online on a date TTD announces. They go very quickly, so have the pilgrim’s details ready before the release.',
  steps: ['Book for one person if you can. Devotees report that single bookings go through more often.', 'Try a weekday. Weekend dates go first.', 'Read the dress and reporting instructions on the token.'] },
 { id: 'senior-citizens', release: 'senior-', title: 'Senior citizens and differently-abled', question: 'How do senior citizens book TTD darshan?',
  answer: 'TTD opens a separate free quota for senior citizens and differently-abled pilgrims on a date it announces. Book it online with the pilgrim’s original ID, and upload a supporting document if the form asks for one.',
  steps: ['Check TTD’s current age and medical rules before the release.', 'Check how many companions are allowed. Family members beyond that need their own tickets.', 'Keep the supporting document ready as a small image or PDF.'] },
 { id: 'srivani', release: 'srivani-', title: 'Srivani Trust darshan', question: 'How do I book Srivani Trust darshan?',
  answer: 'Srivani darshan comes with a donation to the Srivani Trust: ₹10,000 per person, plus a ₹500 ticket. TTD offers tickets in advance and on the same day, and both sell out in minutes.',
  steps: ['Check TTD’s notice for this month’s advance release and the same-day opening time.', 'Book the donation and the darshan together for every person.', 'Carry the same original ID you entered while booking.', 'Check your SMS before you travel, because TTD can move or cancel slots on very busy days.'] },
 { id: 'srivari-seva', release: 'srivari-seva-', title: 'Srivari Seva volunteering', question: 'How do I apply for Srivari Seva?',
  answer: 'Srivari Seva is volunteer service at Tirumala. TTD opens batches on dates it announces. Create your volunteer profile before then, because the application form is long and batches fill quickly.',
  steps: ['Check the age limit and the length of the seva for the batch you want.', 'Keep your photo, ID and education document ready as files.', 'Plan your return for after the last day of the seva.'] }
];

export const beforeRelease = [
 'Confirm the release date and time in TTD’s own notice.',
 'Check that you can log in and that your phone receives the OTP.',
 'Write down each pilgrim’s name, age, gender and ID number exactly as printed on the ID.',
 'Agree on two or three dates and slots with everyone who is travelling.',
 'Keep a payment method ready. Devotees report fewer failures with UPI than with cards in the rush.'
];

export const bookingFaq = [
 ['What is the official website for TTD booking?', 'TTD’s booking site is ttdevasthanams.ap.gov.in. Do not buy darshan tickets from people selling them on WhatsApp, Instagram or Telegram.'],
 ['How far ahead do TTD tickets open?', 'Most Tirumala quotas open about three months ahead. Quotas opening in December 2026, for example, are for March 2027. TTD announces the exact dates each month.'],
 ['What time do TTD tickets open?', 'Most quotas open at 10:00 AM or 3:00 PM India time, depending on the booking. Check the table on this page and TTD’s notice for your month.'],
 ['Money was debited but I got no ticket. What should I do?', 'Check your booking history first. If there is no booking, note the transaction reference and wait for the refund to the same account. If it does not arrive, contact TTD with that reference.'],
 ['How can I fill pilgrim details faster on the TTD website?', 'Save them before booking day. TTD Autofill Assistant, an independent extension for Chrome and Firefox, stores up to 6 pilgrims and fills the form in one click. Pilgrim-booking autofill needs a paid pass. It does not skip the queue or guarantee a ticket.']
];
