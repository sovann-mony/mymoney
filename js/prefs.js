// ============================================================
// MyMoney — preferences: language (English / Khmer) + theme (light / dark / auto)
// Saved per device in localStorage.
// ============================================================

window.Prefs = (function () {
  const DICT = {
    en: {
      // nav / screens
      "nav.home": "Home", "nav.cards": "Accounts", "nav.activity": "Activity", "nav.budget": "Budget", "nav.goals": "Goals", "nav.more": "More",
      "scr.dashboard": "Dashboard", "scr.accounts": "Accounts", "scr.transactions": "Transactions", "scr.budgets": "Budgets",
      "scr.goals": "Goals & savings", "scr.bills": "Bills & subscriptions", "scr.debts": "Debts & loans",
      "scr.reports": "Reports & insights", "scr.settings": "Settings", "scr.more": "More",
      // greeting
      "greet.morning": "Good morning", "greet.afternoon": "Good afternoon", "greet.evening": "Good evening",
      // auth
      "auth.welcome": "Welcome back", "auth.welcomeSub": "Sign in to your personal finance control.",
      "auth.create": "Create your account", "auth.createSub": "Start tracking your money in a minute.",
      "auth.name": "Name", "auth.namePh": "Your name", "auth.email": "Email", "auth.password": "Password",
      "auth.signIn": "Sign in", "auth.createBtn": "Create account", "auth.wait": "Please wait…",
      "auth.newHere": "New here?", "auth.haveAccount": "Already have an account?",
      "auth.forgot": "Forgot password?", "auth.forgotNeedEmail": "Enter your email above first.",
      "auth.forgotSent": "Check your email for a password reset link.",
      "auth.confirmEmail": "Check your email to confirm, then sign in.",
      "auth.newPassword": "Enter a new password (at least 6 characters):",
      "auth.passwordUpdated": "Password updated.",
      "auth.notConfigured": "Almost there", "auth.notConfiguredSub": "Add your Supabase URL and anon key in js/config.js, then reload.",
      "auth.error": "Something went wrong.",
      // common
      "c.add": "Add", "c.save": "Save", "c.cancel": "Cancel", "c.delete": "Delete", "c.saved": "Saved", "c.deleted": "Deleted",
      "c.viewAll": "View all", "c.seeAll": "See all", "c.allBills": "All bills", "c.none": "—",
      "c.couldntSave": "Couldn't save", "c.couldntDelete": "Couldn't delete", "c.couldntLoad": "Couldn't load this screen.",
      "c.confirmDelete": "Delete this {x}?", "c.uncategorized": "Uncategorized",
      "c.amount": "Amount", "c.name": "Name", "c.date": "Date", "c.account": "Account", "c.category": "Category", "c.description": "Description",
      "c.thisMonth": "this month",
      "x.transaction": "transaction", "x.account": "account", "x.bill": "bill", "x.debt": "debt", "x.transfer": "transfer", "x.goal": "goal",
      // dashboard
      "d.netWorth": "Net worth", "d.vsLastMonth": "vs last month", "d.income": "Income · this month", "d.spending": "Spending · this month",
      "d.daily": "Daily spending", "d.avgDay": "Avg {x} / day", "d.budget": "This month's budget", "d.upcoming": "Upcoming bills",
      "d.recent": "Recent activity", "d.noTxns": "No transactions yet. Tap + to add one.", "d.notifications": "Notifications",
      // accounts
      "a.assets": "Total assets", "a.debt": "Total debt", "a.yours": "Your accounts", "a.none": "No accounts yet. Tap + to add one.",
      "a.addAccount": "+ Add account", "a.transfer": "Transfer", "a.recentTransfers": "Recent transfers", "a.transferLabel": "Transfer",
      "a.type.bank": "Bank account", "a.type.card": "Credit card", "a.type.cash": "Cash", "a.type.ewallet": "E-wallet",
      // transactions
      "t.all": "All", "t.income": "Income", "t.expense": "Expense", "t.none": "No transactions yet. Tap + to add one.",
      "t.noneFilter": "No transactions match this filter.", "t.today": "Today",
      // budgets
      "b.spentOf": "Spent of {x}", "b.remaining": "Remaining", "b.used": "{x}% used", "b.daysLeft": "{x} days left",
      "b.byCategory": "By category — tap to set", "b.setBudget": "Set budget", "b.monthly": "Monthly limit for {x}",
      "b.title": "Budget — {x}", "b.saved": "Budget saved",
      // goals
      "g.none": "No goals yet. Tap + to set a savings goal.", "g.add": "+ Add a new goal", "g.of": "{a} of {b}",
      "g.onTrack": "On track", "g.behind": "Behind pace", "g.reached": "Reached", "g.inProgress": "In progress", "g.by": "by {x}",
      "g.new": "New goal", "g.name": "Goal name", "g.namePh": "e.g. Emergency fund", "g.target": "Target amount", "g.savedSoFar": "Saved so far",
      "g.targetDate": "Target date (optional)", "g.addTo": "Add to “{x}”", "g.amountToAdd": "Amount to add", "g.added": "Added to goal",
      "g.goalAdded": "Goal added", "g.needNameTarget": "Enter a name and target",
      // bills
      "bl.recurring": "Monthly recurring", "bl.due7": "Due within 7 days", "bl.due": "Due {x}", "bl.none": "No bills yet. Tap + to add a recurring bill.",
      "bl.add": "+ Add a recurring bill", "bl.hint": "Tap the check to log a bill now. Bills with auto-post on are logged for you on their due date.",
      "bl.autoOn": "Auto-post: on", "bl.autoOff": "Auto-post: off", "bl.needAccount": "This bill needs a Pay-from account first",
      "bl.status.logged": "Logged", "bl.status.overdue": "Overdue", "bl.status.today": "Due today", "bl.status.in": "Due in {x}d", "bl.status.upcoming": "Upcoming",
      "bl.logged": "Bill logged as paid", "bl.addTitle": "Add recurring bill", "bl.dueDay": "Due day (1-31)", "bl.payFrom": "Pay from",
      "bl.autoLabel": "Auto-post on the due date", "bl.autoHint": "Needs a \"Pay from\" account", "bl.pickAccount": "Pick a Pay-from account for auto-post",
      "bl.billAdded": "Bill added", "bl.namePh": "e.g. Internet", "bl.logPayment": "Log as paid this month",
      // debts
      "db.owed": "Total owed", "db.min": "Min. monthly", "db.none": "No debts tracked. Tap + to add a loan or card balance.", "db.add": "+ Add a debt",
      "db.apr": "{x}% APR", "db.noInterest": "No interest", "db.minX": "min {x}", "db.addTitle": "Add debt", "db.balance": "Balance owed",
      "db.aprLabel": "APR %", "db.minLabel": "Min. monthly payment", "db.added": "Debt added", "db.namePh": "e.g. Visa card",
      // reports
      "r.month": "This month", "r.last": "Last month", "r.3m": "3 months", "r.6m": "6 months", "r.year": "This year",
      "r.lastMonthL": "Last month", "r.3mL": "Last 3 months", "r.6mL": "Last 6 months",
      "r.byCategory": "Spending by category · {x}", "r.total": "Total", "r.noSpending": "No spending recorded in this period.",
      "r.trend": "Income vs expense · last 6 months", "r.export": "Export transactions (CSV)", "r.exported": "Exported CSV",
      "r.openBrowser": "Opening in your browser to export…",
      // more / settings
      "m.bills": "Bills & subscriptions", "m.billsSub": "Recurring payments and reminders", "m.debts": "Debts & loans", "m.debtsSub": "Balances and payoff",
      "m.reports": "Reports & insights", "m.reportsSub": "Spending breakdown and trends", "m.settings": "Settings", "m.settingsSub": "Profile, currency, categories",
      "m.signOut": "Sign out", "m.prefs": "Display",
      "p.language": "Language", "p.theme": "Theme", "p.light": "Light", "p.dark": "Dark", "p.auto": "Auto",
      "c.currency": "Currency", "c.dueDay": "due day {x}", "c.dueDayLabel": "Payment due day (1–31)",
      "md.cardNegHint": "For a credit card, enter what you owe as a negative balance, e.g. -250.",
      "md.received": "Amount received", "md.fxHint": "Filled in at 1 USD = {r} ៛. Edit it to match the real rate.",
      "s.rate": "KHR per 1 USD", "s.rateHint": "Used to add up USD and KHR accounts in totals and reports.", "s.needRate": "Enter a rate above 0",
      "s.alerts": "Telegram alerts", "s.alertsOn": "Send alerts to Telegram", "s.chatId": "Group chat ID",
      "s.alertsHint": "Over budget, goal reached, card and loan due dates (3 days before), and a monthly report on the 1st.",
      "s.testAlert": "Send test alert", "s.sendReport": "Send report now", "s.badChat": "Chat ID should be a number like -4991807280",
      "s.rpc.sent": "Sent to Telegram ✓", "s.rpc.no_chat": "Add a group chat ID first", "s.rpc.no_token": "Bot token not set up in Supabase yet", "s.rpc.no_profile": "Profile not found",
      "s.editProfile": "Profile & settings", "s.changePhoto": "Change photo", "s.removePhoto": "Remove photo",
      "s.photoSaved": "Photo updated", "s.photoRemoved": "Photo removed", "s.photoBad": "Please choose an image file",
      "md.editTxn": "Edit transaction", "md.editAccount": "Edit account", "g.edit": "Edit goal", "bl.editTitle": "Edit bill", "db.editTitle": "Edit debt",
      "md.openingBalance": "Starting balance", "md.openingHint": "Balance now: {x}. It updates from the starting balance plus your transactions.", "c.tapToEdit": "Tap an item to edit it",
      "d.qa.expense": "Expense", "d.qa.income": "Income", "d.qa.transfer": "Transfer", "d.qa.goal": "New goal",
      "d.byCat": "Spending by category", "d.spent": "Spent", "d.other": "Other", "d.sixMonths": "Last 6 months", "d.netThisMonth": "Net this month",
      "d.left": "left", "d.setBudgets": "Set budgets", "d.goals": "Savings goals", "d.noLastMonth": "No data last month",
      "s.currency": "Base currency", "s.categories": "Categories", "s.addCategory": "+ Add a category", "s.expense": "expense", "s.income": "income",
      // modals
      "md.addTxn": "Add transaction", "md.txnPh": "e.g. Groceries", "md.txnAdded": "Transaction added", "md.needDescAmount": "Enter a description and amount",
      "md.needAccountFirst": "Add an account first", "md.addAccount": "Add account", "md.accPh": "e.g. ABA Savings", "md.type": "Type",
      "md.currentBalance": "Current balance", "md.accAdded": "Account added", "md.needName": "Enter a name",
      "md.transferTitle": "Transfer money", "md.from": "From", "md.to": "To", "md.transferAdded": "Transfer added", "md.twoAccounts": "Add at least two accounts first",
      "md.differentAccounts": "Choose two different accounts", "md.needAmount": "Enter an amount",
      "md.addCategory": "Add category", "md.catPh": "e.g. Education", "md.color": "Color", "md.catAdded": "Category added",
      "md.updated": "Updated", "md.couldntUpdate": "Couldn't update", "md.autoOn": "Auto-post on", "md.autoOff": "Auto-post off"
    },
    km: {
      "nav.home": "ទំព័រដើម", "nav.cards": "គណនី", "nav.activity": "សកម្មភាព", "nav.budget": "ថវិកា", "nav.goals": "គោលដៅ", "nav.more": "ច្រើនទៀត",
      "scr.dashboard": "ផ្ទាំងគ្រប់គ្រង", "scr.accounts": "គណនី", "scr.transactions": "ប្រតិបត្តិការ", "scr.budgets": "ថវិកា",
      "scr.goals": "គោលដៅ និងការសន្សំ", "scr.bills": "វិក្កយបត្រ និងការជាវ", "scr.debts": "បំណុល និងប្រាក់កម្ចី",
      "scr.reports": "របាយការណ៍ និងការវិភាគ", "scr.settings": "ការកំណត់", "scr.more": "ច្រើនទៀត",
      "greet.morning": "អរុណសួស្តី", "greet.afternoon": "ទិវាសួស្តី", "greet.evening": "សាយណ្ហសួស្តី",
      "auth.welcome": "សូមស្វាគមន៍ការត្រឡប់មកវិញ", "auth.welcomeSub": "ចូលទៅកាន់ការគ្រប់គ្រងហិរញ្ញវត្ថុផ្ទាល់ខ្លួនរបស់អ្នក។",
      "auth.create": "បង្កើតគណនីរបស់អ្នក", "auth.createSub": "ចាប់ផ្ដើមតាមដានលុយរបស់អ្នកក្នុងរយៈពេលមួយនាទី។",
      "auth.name": "ឈ្មោះ", "auth.namePh": "ឈ្មោះរបស់អ្នក", "auth.email": "អ៊ីមែល", "auth.password": "ពាក្យសម្ងាត់",
      "auth.signIn": "ចូល", "auth.createBtn": "បង្កើតគណនី", "auth.wait": "សូមរង់ចាំ…",
      "auth.newHere": "ថ្មីនៅទីនេះ?", "auth.haveAccount": "មានគណនីរួចហើយ?",
      "auth.forgot": "ភ្លេចពាក្យសម្ងាត់?", "auth.forgotNeedEmail": "សូមបញ្ចូលអ៊ីមែលរបស់អ្នកខាងលើជាមុនសិន។",
      "auth.forgotSent": "សូមពិនិត្យអ៊ីមែលរបស់អ្នក ដើម្បីយកតំណកំណត់ពាក្យសម្ងាត់ឡើងវិញ។",
      "auth.confirmEmail": "សូមពិនិត្យអ៊ីមែលដើម្បីបញ្ជាក់ រួចចូលម្ដងទៀត។",
      "auth.newPassword": "បញ្ចូលពាក្យសម្ងាត់ថ្មី (យ៉ាងតិច ៦ តួអក្សរ)៖",
      "auth.passwordUpdated": "បានធ្វើបច្ចុប្បន្នភាពពាក្យសម្ងាត់។",
      "auth.notConfigured": "ជិតរួចរាល់ហើយ", "auth.notConfiguredSub": "បន្ថែម Supabase URL និង anon key ក្នុង js/config.js រួចផ្ទុកឡើងវិញ។",
      "auth.error": "មានបញ្ហាអ្វីមួយកើតឡើង។",
      "c.add": "បន្ថែម", "c.save": "រក្សាទុក", "c.cancel": "បោះបង់", "c.delete": "លុប", "c.saved": "បានរក្សាទុក", "c.deleted": "បានលុប",
      "c.viewAll": "មើលទាំងអស់", "c.seeAll": "មើលទាំងអស់", "c.allBills": "វិក្កយបត្រទាំងអស់", "c.none": "—",
      "c.couldntSave": "មិនអាចរក្សាទុកបាន", "c.couldntDelete": "មិនអាចលុបបាន", "c.couldntLoad": "មិនអាចផ្ទុកអេក្រង់នេះបាន។",
      "c.confirmDelete": "លុប{x}នេះមែនទេ?", "c.uncategorized": "គ្មានប្រភេទ",
      "c.amount": "ចំនួនទឹកប្រាក់", "c.name": "ឈ្មោះ", "c.date": "កាលបរិច្ឆេទ", "c.account": "គណនី", "c.category": "ប្រភេទ", "c.description": "ការពិពណ៌នា",
      "c.thisMonth": "ខែនេះ",
      "x.transaction": "ប្រតិបត្តិការ", "x.account": "គណនី", "x.bill": "វិក្កយបត្រ", "x.debt": "បំណុល", "x.transfer": "ការផ្ទេរ", "x.goal": "គោលដៅ",
      "d.netWorth": "ទ្រព្យសម្បត្តិសុទ្ធ", "d.vsLastMonth": "ធៀបនឹងខែមុន", "d.income": "ចំណូល · ខែនេះ", "d.spending": "ចំណាយ · ខែនេះ",
      "d.daily": "ការចំណាយប្រចាំថ្ងៃ", "d.avgDay": "មធ្យម {x} / ថ្ងៃ", "d.budget": "ថវិកាខែនេះ", "d.upcoming": "វិក្កយបត្រជិតដល់",
      "d.recent": "សកម្មភាពថ្មីៗ", "d.noTxns": "មិនទាន់មានប្រតិបត្តិការនៅឡើយ។ ចុច + ដើម្បីបន្ថែម។", "d.notifications": "ការជូនដំណឹង",
      "a.assets": "ទ្រព្យសកម្មសរុប", "a.debt": "បំណុលសរុប", "a.yours": "គណនីរបស់អ្នក", "a.none": "មិនទាន់មានគណនីនៅឡើយ។ ចុច + ដើម្បីបន្ថែម។",
      "a.addAccount": "+ បន្ថែមគណនី", "a.transfer": "ផ្ទេរប្រាក់", "a.recentTransfers": "ការផ្ទេរថ្មីៗ", "a.transferLabel": "ការផ្ទេរ",
      "a.type.bank": "គណនីធនាគារ", "a.type.card": "កាតឥណទាន", "a.type.cash": "សាច់ប្រាក់", "a.type.ewallet": "កាបូបអេឡិចត្រូនិក",
      "t.all": "ទាំងអស់", "t.income": "ចំណូល", "t.expense": "ចំណាយ", "t.none": "មិនទាន់មានប្រតិបត្តិការនៅឡើយ។ ចុច + ដើម្បីបន្ថែម។",
      "t.noneFilter": "គ្មានប្រតិបត្តិការត្រូវនឹងតម្រងនេះទេ។", "t.today": "ថ្ងៃនេះ",
      "b.spentOf": "បានចំណាយពី {x}", "b.remaining": "នៅសល់", "b.used": "បានប្រើ {x}%", "b.daysLeft": "នៅសល់ {x} ថ្ងៃ",
      "b.byCategory": "តាមប្រភេទ — ចុចដើម្បីកំណត់", "b.setBudget": "កំណត់ថវិកា", "b.monthly": "ដែនកំណត់ប្រចាំខែសម្រាប់ {x}",
      "b.title": "ថវិកា — {x}", "b.saved": "បានរក្សាទុកថវិកា",
      "g.none": "មិនទាន់មានគោលដៅនៅឡើយ។ ចុច + ដើម្បីកំណត់គោលដៅសន្សំ។", "g.add": "+ បន្ថែមគោលដៅថ្មី", "g.of": "{a} នៃ {b}",
      "g.onTrack": "តាមគម្រោង", "g.behind": "យឺតជាងគម្រោង", "g.reached": "សម្រេចបាន", "g.inProgress": "កំពុងដំណើរការ", "g.by": "ត្រឹម {x}",
      "g.new": "គោលដៅថ្មី", "g.name": "ឈ្មោះគោលដៅ", "g.namePh": "ឧ. ប្រាក់បម្រុងបន្ទាន់", "g.target": "ចំនួនគោលដៅ", "g.savedSoFar": "បានសន្សំរួច",
      "g.targetDate": "កាលបរិច្ឆេទគោលដៅ (ជម្រើស)", "g.addTo": "បន្ថែមទៅ “{x}”", "g.amountToAdd": "ចំនួនដែលត្រូវបន្ថែម", "g.added": "បានបន្ថែមទៅគោលដៅ",
      "g.goalAdded": "បានបន្ថែមគោលដៅ", "g.needNameTarget": "សូមបញ្ចូលឈ្មោះ និងចំនួនគោលដៅ",
      "bl.recurring": "ប្រចាំខែ", "bl.due7": "ដល់កំណត់ក្នុង ៧ ថ្ងៃ", "bl.due": "ដល់កំណត់ {x}", "bl.none": "មិនទាន់មានវិក្កយបត្រនៅឡើយ។ ចុច + ដើម្បីបន្ថែម។",
      "bl.add": "+ បន្ថែមវិក្កយបត្រប្រចាំខែ", "bl.hint": "ចុចសញ្ញាធីក ដើម្បីកត់ត្រាវិក្កយបត្រឥឡូវនេះ។ វិក្កយបត្រដែលបើកការចុះបញ្ជីស្វ័យប្រវត្តិ នឹងត្រូវកត់ត្រាដោយស្វ័យប្រវត្តិនៅថ្ងៃដល់កំណត់។",
      "bl.autoOn": "ចុះបញ្ជីស្វ័យប្រវត្តិ៖ បើក", "bl.autoOff": "ចុះបញ្ជីស្វ័យប្រវត្តិ៖ បិទ", "bl.needAccount": "វិក្កយបត្រនេះត្រូវការគណនីបង់ប្រាក់ជាមុនសិន",
      "bl.status.logged": "បានកត់ត្រា", "bl.status.overdue": "ហួសកំណត់", "bl.status.today": "ដល់កំណត់ថ្ងៃនេះ", "bl.status.in": "នៅសល់ {x} ថ្ងៃ", "bl.status.upcoming": "ខាងមុខ",
      "bl.logged": "បានកត់ត្រាថាបានបង់", "bl.addTitle": "បន្ថែមវិក្កយបត្រប្រចាំខែ", "bl.dueDay": "ថ្ងៃដល់កំណត់ (១-៣១)", "bl.payFrom": "បង់ពី",
      "bl.autoLabel": "ចុះបញ្ជីស្វ័យប្រវត្តិនៅថ្ងៃដល់កំណត់", "bl.autoHint": "ត្រូវការគណនី \"បង់ពី\"", "bl.pickAccount": "សូមជ្រើសរើសគណនីបង់ប្រាក់សម្រាប់ការចុះបញ្ជីស្វ័យប្រវត្តិ",
      "bl.billAdded": "បានបន្ថែមវិក្កយបត្រ", "bl.namePh": "ឧ. អ៊ីនធឺណិត", "bl.logPayment": "កត់ត្រាថាបានបង់ខែនេះ",
      "db.owed": "ជំពាក់សរុប", "db.min": "អប្បបរមាប្រចាំខែ", "db.none": "មិនទាន់មានបំណុលនៅឡើយ។ ចុច + ដើម្បីបន្ថែម។", "db.add": "+ បន្ថែមបំណុល",
      "db.apr": "ការប្រាក់ {x}% ប្រចាំឆ្នាំ", "db.noInterest": "គ្មានការប្រាក់", "db.minX": "អប្បបរមា {x}", "db.addTitle": "បន្ថែមបំណុល", "db.balance": "សមតុល្យជំពាក់",
      "db.aprLabel": "អត្រាការប្រាក់ប្រចាំឆ្នាំ %", "db.minLabel": "ការបង់អប្បបរមាប្រចាំខែ", "db.added": "បានបន្ថែមបំណុល", "db.namePh": "ឧ. កាត Visa",
      "r.month": "ខែនេះ", "r.last": "ខែមុន", "r.3m": "៣ ខែ", "r.6m": "៦ ខែ", "r.year": "ឆ្នាំនេះ",
      "r.lastMonthL": "ខែមុន", "r.3mL": "៣ ខែចុងក្រោយ", "r.6mL": "៦ ខែចុងក្រោយ",
      "r.byCategory": "ចំណាយតាមប្រភេទ · {x}", "r.total": "សរុប", "r.noSpending": "មិនមានការចំណាយក្នុងរយៈពេលនេះទេ។",
      "r.trend": "ចំណូល ធៀបនឹង ចំណាយ · ៦ ខែចុងក្រោយ", "r.export": "នាំចេញប្រតិបត្តិការ (CSV)", "r.exported": "បាននាំចេញ CSV",
      "r.openBrowser": "កំពុងបើកក្នុងកម្មវិធីរុករក ដើម្បីនាំចេញ…",
      "m.bills": "វិក្កយបត្រ និងការជាវ", "m.billsSub": "ការបង់ប្រាក់ប្រចាំ និងការរំលឹក", "m.debts": "បំណុល និងប្រាក់កម្ចី", "m.debtsSub": "សមតុល្យ និងការសងបំណុល",
      "m.reports": "របាយការណ៍ និងការវិភាគ", "m.reportsSub": "ការបែងចែកចំណាយ និងនិន្នាការ", "m.settings": "ការកំណត់", "m.settingsSub": "ប្រវត្តិរូប រូបិយប័ណ្ណ ប្រភេទ",
      "m.signOut": "ចាកចេញ", "m.prefs": "ការបង្ហាញ",
      "p.language": "ភាសា", "p.theme": "ពណ៌ផ្ទៃ", "p.light": "ភ្លឺ", "p.dark": "ងងឹត", "p.auto": "ស្វ័យប្រវត្តិ",
      "c.currency": "រូបិយប័ណ្ណ", "c.dueDay": "ថ្ងៃផុតកំណត់ {x}", "c.dueDayLabel": "ថ្ងៃត្រូវបង់ប្រាក់ (1–31)",
      "md.cardNegHint": "សម្រាប់កាតឥណទាន បញ្ចូលចំនួនជំពាក់ជាសមតុល្យអវិជ្ជមាន ឧ. -250។",
      "md.received": "ចំនួនទទួលបាន", "md.fxHint": "គណនាតាម 1 USD = {r} ៛។ អាចកែតម្រូវតាមអត្រាពិត។",
      "s.rate": "រៀល ក្នុង 1 ដុល្លារ", "s.rateHint": "ប្រើសម្រាប់បូកគណនី USD និង KHR ក្នុងសរុប និងរបាយការណ៍។", "s.needRate": "សូមបញ្ចូលអត្រាធំជាង 0",
      "s.alerts": "ការជូនដំណឹង Telegram", "s.alertsOn": "ផ្ញើការជូនដំណឹងទៅ Telegram", "s.chatId": "លេខសម្គាល់ក្រុម (Chat ID)",
      "s.alertsHint": "លើសថវិកា សម្រេចគោលដៅ ថ្ងៃបង់កាត និងកម្ចី (មុន 3 ថ្ងៃ) និងរបាយការណ៍ប្រចាំខែនៅថ្ងៃទី 1។",
      "s.testAlert": "ផ្ញើសារសាកល្បង", "s.sendReport": "ផ្ញើរបាយការណ៍ឥឡូវ", "s.badChat": "Chat ID ត្រូវជាលេខ ឧ. -4991807280",
      "s.rpc.sent": "បានផ្ញើទៅ Telegram ✓", "s.rpc.no_chat": "សូមបញ្ចូល Chat ID ជាមុនសិន", "s.rpc.no_token": "មិនទាន់ដាក់ Bot token ក្នុង Supabase", "s.rpc.no_profile": "រកមិនឃើញប្រវត្តិរូប",
      "s.editProfile": "ប្រវត្តិរូប និងការកំណត់", "s.changePhoto": "ប្តូររូបថត", "s.removePhoto": "លុបរូបថត",
      "s.photoSaved": "បានប្តូររូបថត", "s.photoRemoved": "បានលុបរូបថត", "s.photoBad": "សូមជ្រើសរើសឯកសាររូបភាព",
      "md.editTxn": "កែប្រតិបត្តិការ", "md.editAccount": "កែគណនី", "g.edit": "កែគោលដៅ", "bl.editTitle": "កែវិក្កយបត្រ", "db.editTitle": "កែបំណុល",
      "md.openingBalance": "សមតុល្យដំបូង", "md.openingHint": "សមតុល្យបច្ចុប្បន្ន៖ {x}។ គណនាពីសមតុល្យដំបូង បូកប្រតិបត្តិការរបស់អ្នក។", "c.tapToEdit": "ចុចលើធាតុណាមួយដើម្បីកែ",
      "d.qa.expense": "ចំណាយ", "d.qa.income": "ចំណូល", "d.qa.transfer": "ផ្ទេរ", "d.qa.goal": "គោលដៅថ្មី",
      "d.byCat": "ចំណាយតាមប្រភេទ", "d.spent": "បានចំណាយ", "d.other": "ផ្សេងៗ", "d.sixMonths": "៦ ខែចុងក្រោយ", "d.netThisMonth": "សុទ្ធខែនេះ",
      "d.left": "នៅសល់", "d.setBudgets": "កំណត់ថវិកា", "d.goals": "គោលដៅសន្សំ", "d.noLastMonth": "គ្មានទិន្នន័យខែមុន",
      "s.currency": "រូបិយប័ណ្ណគោល", "s.categories": "ប្រភេទ", "s.addCategory": "+ បន្ថែមប្រភេទ", "s.expense": "ចំណាយ", "s.income": "ចំណូល",
      "md.addTxn": "បន្ថែមប្រតិបត្តិការ", "md.txnPh": "ឧ. ទិញម្ហូប", "md.txnAdded": "បានបន្ថែមប្រតិបត្តិការ", "md.needDescAmount": "សូមបញ្ចូលការពិពណ៌នា និងចំនួនទឹកប្រាក់",
      "md.needAccountFirst": "សូមបន្ថែមគណនីជាមុនសិន", "md.addAccount": "បន្ថែមគណនី", "md.accPh": "ឧ. ABA សន្សំ", "md.type": "ប្រភេទ",
      "md.currentBalance": "សមតុល្យបច្ចុប្បន្ន", "md.accAdded": "បានបន្ថែមគណនី", "md.needName": "សូមបញ្ចូលឈ្មោះ",
      "md.transferTitle": "ផ្ទេរប្រាក់", "md.from": "ពី", "md.to": "ទៅ", "md.transferAdded": "បានផ្ទេរប្រាក់", "md.twoAccounts": "សូមបន្ថែមគណនីយ៉ាងតិចពីរជាមុនសិន",
      "md.differentAccounts": "សូមជ្រើសរើសគណនីពីរផ្សេងគ្នា", "md.needAmount": "សូមបញ្ចូលចំនួនទឹកប្រាក់",
      "md.addCategory": "បន្ថែមប្រភេទ", "md.catPh": "ឧ. ការអប់រំ", "md.color": "ពណ៌", "md.catAdded": "បានបន្ថែមប្រភេទ",
      "md.updated": "បានធ្វើបច្ចុប្បន្នភាព", "md.couldntUpdate": "មិនអាចធ្វើបច្ចុប្បន្នភាពបាន", "md.autoOn": "បានបើកការចុះបញ្ជីស្វ័យប្រវត្តិ", "md.autoOff": "បានបិទការចុះបញ្ជីស្វ័យប្រវត្តិ"
    }
  };

  // Default category names (created in English by the database) shown in Khmer.
  const CATEGORY_KM = {
    salary: "ប្រាក់ខែ", food: "អាហារ", transport: "ការធ្វើដំណើរ", shopping: "ការទិញទំនិញ",
    bills: "វិក្កយបត្រ", health: "សុខភាព", fun: "កម្សាន្ត"
  };

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } }
  };

  let lang = store.get("mm.lang") === "km" ? "km" : "en";
  let theme = ["light", "dark", "auto"].includes(store.get("mm.theme")) ? store.get("mm.theme") : "auto";
  const listeners = [];

  function t(key, vars) {
    let s = (DICT[lang] && DICT[lang][key]) || DICT.en[key] || key;
    if (vars) Object.keys(vars).forEach((k) => { s = s.split("{" + k + "}").join(vars[k]); });
    return s;
  }

  function catName(name) {
    if (lang !== "km" || !name) return name;
    return CATEGORY_KM[String(name).trim().toLowerCase()] || name;
  }

  function locale() { return lang === "km" ? "km-KH" : "en-US"; }

  function tgScheme() {
    const tg = window.Telegram && window.Telegram.WebApp;
    return tg && tg.initData && tg.colorScheme ? tg.colorScheme : null;
  }
  function resolvedTheme() {
    if (theme !== "auto") return theme;
    const tgs = tgScheme();
    if (tgs) return tgs;
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function applyTheme() {
    const mode = resolvedTheme();
    document.documentElement.setAttribute("data-theme", mode);
    const bg = mode === "dark" ? "#0F1220" : "#F6F7FB";
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) { meta = document.createElement("meta"); meta.name = "theme-color"; document.head.appendChild(meta); }
    meta.content = bg;
    const tg = window.Telegram && window.Telegram.WebApp;
    if (tg && tg.initData) { try { tg.setHeaderColor(bg); tg.setBackgroundColor(bg); } catch (e) { /* older clients */ } }
  }

  function applyLang() {
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.getAttribute("data-i18n")); });
    document.querySelectorAll("[data-i18n-ph]").forEach((el) => { el.placeholder = t(el.getAttribute("data-i18n-ph")); });
  }

  function notify() { listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } }); }

  function setLang(next) { lang = next === "km" ? "km" : "en"; store.set("mm.lang", lang); applyLang(); notify(); }
  function setTheme(next) { theme = ["light", "dark", "auto"].includes(next) ? next : "auto"; store.set("mm.theme", theme); applyTheme(); notify(); }

  // Follow system / Telegram changes while on "auto".
  if (window.matchMedia) {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => { if (theme === "auto") applyTheme(); };
    if (mq.addEventListener) mq.addEventListener("change", onChange); else if (mq.addListener) mq.addListener(onChange);
  }
  const tgApp = window.Telegram && window.Telegram.WebApp;
  if (tgApp && tgApp.initData && tgApp.onEvent) tgApp.onEvent("themeChanged", () => { if (theme === "auto") applyTheme(); });

  applyTheme();
  document.addEventListener("DOMContentLoaded", applyLang);

  return {
    t, catName, locale, setLang, setTheme, applyLang,
    get lang() { return lang; },
    get theme() { return theme; },
    get mode() { return resolvedTheme(); },
    onChange(fn) { listeners.push(fn); }
  };
})();

window.t = window.Prefs.t;
