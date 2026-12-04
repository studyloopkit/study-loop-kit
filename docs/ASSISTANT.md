# Start with your AI assistant on a computer

With a coding assistant (Claude Code, Codex, Antigravity, Cursor…) you send one message and the assistant does
everything: it downloads Study Loop, sets it up, then from the photos of the book makes the lesson's whole pack (the
lesson in the app, its film, the summary and the test to print) and opens it in your browser. You type no command,
open no folder and answer no question about options. The steps it follows are in
[SETUP.md](https://github.com/studyloopkit/study-loop-kit/blob/main/SETUP.md).

<div dir="rtl">

## بالعربية

## ما تحتاجون إليه

- حاسوب عليه مساعد برمجي: Claude Code أو Codex أو Antigravity أو Cursor، أو غيرها. لا حساب في حلقة المراجعة.
- ليس لديكم مساعد بعد؟ ثبّتوه كأيّ تطبيق: [Claude](https://claude.ai/download) (تبويب Code)، أو
  [Codex](https://chatgpt.com/codex)، أو [Antigravity](https://antigravity.google)، أو [Cursor](https://cursor.com).
  لكلّ منها حسابه الخاصّ، وبعضها باشتراك مدفوع.
- لا شيء آخر تحضّرونه. إن احتاج الحاسوب إلى أداة مجّانية (مثل Python)، يسألكم المساعد أوّلًا بكلمات بسيطة، ثمّ
  يثبّتها بنفسه.

## 1. افتحوا مساعدكم

افتحوا مساعدكم على الحاسوب، في محادثة جديدة. لا مجلّد تحضّرونه ولا أمر تكتبونه. إن سألكم في أيّ مجلّد يعمل،
اختاروا مجلّد المستندات (Documents)، فأيّ مجلّد يصلح.

## 2. الصقوا رسالة واحدة

انسخوا هذه الرسالة بالزرّ، والصقوها في المحادثة، وأرسلوها:

> ثبّتْ لي حلقة المراجعة من `https://github.com/studyloopkit/study-loop-kit` واتّبعْ ملفّ `SETUP.md` فيه، ثمّ ساعدْني في درسٍ لطفلي.

قد يطلب مساعدكم إذنكم مرّات قبل أن ينزّل شيئًا أو يثبّته: أجيبوا بنعم (Yes أو Allow). يشرح لكم كلّ خطوة أوّلًا.

## 3. أعطوه صور الكتاب حين يطلبها

اسحبوا صور صفحات الكتاب إلى المحادثة (وصورة قائمة المعلّم إن وُجدت، مع ملاحظاته بخطّ اليد)، أو قولوا له أين هي،
مثلًا: *الصور في التنزيلات*. لا ترتّبوا شيئًا.

**مراجعة كاملة؟** ضعوا كلّ الكتب (PDF) والاختبارات وقائمة المعلّم في مجلّد واحد، وقولوا لمساعدكم أين هو،
مثلًا: *كلّ شيء في مجلّد مراجعة في التنزيلات*. يرتّب المساعد كلّ شيء ويضع خطّة المراجعة ممّا تطلبه الاختبارات
(ومن الكتاب وحده إن لم تكن للمادّة اختبارات)، ولا يطلب صورًا لما في المجلّد. يصنع دروس قائمة المعلّم أوّلًا، ثمّ
يسألكم مرّة واحدة هل يُكمل (قولوا «اصنع كلّ شيء» فلا يسأل). ولكلّ مادّة: اختبار تجريبي على شكل الاختبار الحقيقيّ
مع حلّه، وملخّص المادّة في صفحة واحدة، وورقة كتابة حين كتب المعلّم «مكتوبة». تجدونها كلّها في صفحة واحدة للمراجعة
يفتحها لكم.

## ما يفعله المساعد

1. ينزّل حلقة المراجعة في مجلّد على حاسوبكم اسمه `StudyLoop`، ويجعل مهاراتها متاحة لمساعدكم في كلّ مرّة.
2. يقرأ الصور، ويكتب الدرس ونصّ الفيلم، ويتحقّق منهما حتّى يصيرا سليمين.
3. يصنع حزمة الدرس كاملةً دون أن يسألكم شيئًا: الدرس في التطبيق، وفيلم الدرس بصور الكتاب نفسها (بصوت مسجَّل إن
   كان مفتاح الصوت موجودًا، وإلّا بصوت الجهاز)، والملخّص، وورقة الاختبار التشخيصيّ مع تصحيحها (سؤال لكلّ جزء من
   الدرس، بنوع مختلف لكلّ جزء) ملفّاتِ PDF جاهزة للطباعة، وصفحةً واحدة للدرس تجمعها كلّها. يفتح هذه الصفحة في
   متصفّحكم؛ وتجدون الدرس أيضًا في التطبيق في «دُروسٌ في هذا المُجَلَّد»، ثمّ «لِنَبْدَأ».
4. يقول لكم في رسالة قصيرة ما صار جاهزًا وما تفعلونه بعد ذلك: اطبعوا الاختبار، يجيب عنه طفلكم وحده، ثمّ أرسلوا
   صوره. لوحة الفيلم أوّلًا، أو مظهر آخر، أو صوت آخر: اطلبوها فقط إن أردتم.
5. في أوّل رسالة يقول لكم مرّةً واحدة كيف تحصلون على صوت طبيعيّ مسجَّل: مفتاح مجّانيّ من Google AI Studio
   (https://aistudio.google.com/apikey، ثمّ «Create API key»، ثمّ انسخوه)، تلصقونه في صفحة الصوت في التطبيق
   (يعطيكم رابطها)، لا في المحادثة. المفتاح الواحد يكفي للأفلام وللأسئلة المقروءة. لا ينتظره
   ولا يسألكم عنه مرّة أخرى؛ ودونه يعمل كلّ شيء بصوت الجهاز. حين يصير المفتاح موجودًا يعيد صنع أفلام الدروس الجاهزة
   بالصوت المسجَّل.

## درس جاهز من المعرض

لدرس من [الدروس الجاهزة](../site/index.html) لا حاجة إلى الصور: قولوا لمساعدكم *افتح الدروس الجاهزة*، فيفتح
التطبيق وتجدونها فيه في «دُروسٌ لِقِسْمِ طِفْلي». ثمّ قولوا مثلًا *اصنع فيلم هذا الدرس* أو *اصنع صفحة الملخّص والورقة لهذا الدرس*. ملفّ درس
نزّلتموه من المعرض؟ اسحبوه إلى المحادثة.

## ثمّ تدور الحلقة، والمساعد معكم

- **ورقة مطبوعة:** الملخّص وورقة الاختبار وتصحيحها جاهزة للطباعة في صفحة الدرس. وهناك أيضًا ورقة التطبيق نفسه
  («وَرَقَةُ تَدْريب»)، أو قولوا *اصنع صفحة الملخّص والورقة*: يكتب المساعد صفحة فيها الملخّص وورقة تدرّب جديدة
  وتصحيحها.
- **فيلم الدرس:** يصل مع الحزمة. تريدون لوحة الفيلم أوّلًا لتعتمدوها، أو مظهرًا آخر (سبورة، دفتر، متحف…)؟ قولوا
  *اصنع فيلم الدرس* واذكروا ما تريدون.
- **تصحيح الأجوبة بالصور:** بعد الاختبار، أرسلوا صور الورقة المحلولة في المحادثة. يصحّح المساعد سؤالًا سؤالًا.
  أو من التطبيق: «تَصْحيحُها» ثمّ صوّروا الورقة المحلولة، ثمّ «أَرْسِلْ إِلى مُساعِدي» ثمّ «حِفْظٌ في مِلَفّ»، واسحبوا
  الملفّ إلى المحادثة؛ ويكتب جوابه في ملفّ تفتحونه في التطبيق بـ «فَتْحُ مِلَفّ».
- **فيلم لطفلكم وتمارين جديدة:** مع التصحيح يصنع المساعد فيلمًا قصيرًا على أخطاء طفلكم بالضبط وتمارين جديدة عليها،
  ويجدّد صفحة الدرس. والحلقة تستمرّ.
- **التدرّب على الهاتف:** قولوا *صِلِ الهاتِف* (connect the phone) والهاتف على شبكة Wi-Fi نفسها: يظهر رمز يمسحه
  التطبيق، ثمّ تصل الملفّات إلى الحاسوب وتعود الأجوبة دون نسخ ولصق.

## جمل مفيدة

- افتح حلقة المراجعة
- اصنع درسًا لطفلي من هذه الصور
- كلّ الكتب والاختبارات في هذا المجلّد، ثمّ: تابع المراجعة
- اصنع كلّ شيء / اصنع التاريخ فقط
- اصنع اختبارًا تجريبيًّا في التاريخ
- صحّح هذه الورقة
- اصنع فيلم الدرس
- أضف أسئلة على الجزء الذي يخطئ فيه
- حدِّثْ حلقة المراجعة
- صِلِ الهاتِف، ثمّ أَجِبِ الهاتِف

## في المرّة القادمة

يبقى التطبيق يعمل بعد انتهاء المحادثة، حتّى يُعاد تشغيل الحاسوب. في المرّة القادمة افتحوا مساعدكم (في أيّ مجلّد) وقولوا
*افتح حلقة المراجعة*، أو اطلبوا مباشرة: المهارات مثبّتة، وهي تدلّ المساعد على مجلّد `StudyLoop`. ولنسخة أحدث قولوا
*حدِّثْ حلقة المراجعة*: يحدّثها دون أن يمسّ دروسكم وصوركم.

## الخصوصية

- يقرأ مساعدكم الصور عبر خدمته للذكاء الاصطناعي، كما في أيّ محادثة.
- تبقى الصور والنتائج في مجلّد `StudyLoop` على حاسوبكم: لا شيء في المشروع يُرسلها أو ينشرها.
- لا حاجة إلى اسم طفلكم. الدروس تخاطب التلميذ(ة) ولا تحمل أيّ معلومة عنه.

## للفضوليّين: الخطوات باليد

هذا ما يفعله المساعد، لمن يريد أن يفعله بنفسه في طرفيّة (يحتاج إلى git وPython 3.9 أو أحدث):

```bash
git clone https://github.com/studyloopkit/study-loop-kit ~/StudyLoop
cd ~/StudyLoop
python3 slk.py setup                      # التجهيز كلّه: المهارات ثمّ الفحص، حتّى SETUP OK
python3 slk.py install                    # المهارات لـ Claude Code وCodex وCursor وAntigravity
python3 slk.py check subjects/<المادّة>/<الوحدة>/lesson.json
python3 slk.py make subjects/<المادّة>/<الوحدة>   # الحزمة كاملة: الفيلم، ملفّات PDF، صفحة الدرس، التطبيق
python3 slk.py serve subjects/<المادّة>    # التطبيق: http://127.0.0.1:8765/app/
```

يكتب المساعد الدروس في `subjects/<المادّة>/<الوحدة>/`، ويضع ما ترسلونه من ملفّات في `inbox/`؛ يتجاهلهما git، فلا يخرجان من حاسوبكم.

يضع `python3 slk.py install` المهارات حيث يقرؤها كلّ مساعد: `~/.claude/skills` (Claude Code)، و`~/.agents/skills`
(Codex وCursor)، و`~/.gemini/config/skills` (Antigravity). ودونها يكفي فتح المجلّد في المساعد: يقرأ `AGENTS.md`
(وClaude Code يقرأ `CLAUDE.md`).

</div>

## En français

## Ce qu’il faut

- Un ordinateur avec un assistant de code : Claude Code, Codex, Antigravity, Cursor ou un autre. Aucun compte Study
  Loop.
- Pas encore d’assistant ? Installez-le comme une autre application : [Claude](https://claude.ai/download) (onglet
  Code), [Codex](https://chatgpt.com/codex), [Antigravity](https://antigravity.google) ou [Cursor](https://cursor.com).
  Chacun a son propre compte, certains avec un abonnement payant.
- Rien d’autre à préparer. Si l’ordinateur a besoin d’un outil gratuit (comme Python), l’assistant vous le demande
  d’abord, avec des mots simples, puis l’installe lui-même.

## 1. Ouvrez votre assistant

Ouvrez votre assistant sur l’ordinateur, dans une nouvelle conversation. Aucun dossier à préparer, aucune commande à
taper. S’il demande dans quel dossier travailler, choisissez Documents (n’importe lequel convient).

## 2. Collez un seul message

Copiez ce message avec le bouton, collez-le dans la conversation et envoyez-le :

> Installe-moi Study Loop depuis `https://github.com/studyloopkit/study-loop-kit` et suis son fichier `SETUP.md`, puis aide-moi à faire une leçon pour mon enfant.

Votre assistant peut demander plusieurs fois votre accord avant de télécharger ou d’installer quelque chose : répondez
Oui (Yes ou Allow). Il explique chaque étape d’abord.

## 3. Donnez-lui les photos du livre quand il les demande

Glissez les photos des pages du livre dans la conversation (et la liste de la maîtresse s’il y en a une, avec ses
notes à la main), ou dites-lui où elles sont, par exemple *les photos sont dans Téléchargements*. Ne triez rien.

**Toute une révision ?** Mettez tous les livres (PDF), les examens et la liste de la maîtresse dans un seul
dossier, et dites à votre assistant où il est, par exemple *tout est dans le dossier Révision des Téléchargements*.
Il trie tout et fait le plan de la révision à partir de ce que demandent les examens (à partir du livre seul si une
matière n’a pas d’examens), sans demander de photos de ce qui est dans le dossier. Il fait d’abord les leçons de la
liste de la maîtresse, puis vous demande une seule fois s’il continue (dites « fais tout » et il ne demande pas). Pour
chaque matière : un examen blanc au format du vrai examen avec son corrigé, un résumé de la matière en une page, et une
fiche d’écriture quand la maîtresse a écrit « écrit » (« مكتوبة »). Tout est sur une seule page de la révision qu’il
vous ouvre.

## Ce que fait l’assistant

1. Il télécharge Study Loop dans un dossier `StudyLoop` de votre ordinateur, et rend ses compétences disponibles
   pour votre assistant, à chaque fois.
2. Il lit les photos, écrit la leçon et le texte du film, et les vérifie jusqu’à ce qu’ils soient justes.
3. Il fait tout le paquet de la leçon, sans rien vous demander : la leçon dans l’application, le film de la leçon avec
   les images du livre (une voix enregistrée si la clé de voix est déjà là, sinon la voix de l’appareil), le résumé
   et la fiche du test diagnostique avec son corrigé (une question par partie de la leçon, d’un type différent pour
   chaque partie), en PDF prêts à imprimer, et une seule page de la leçon qui les réunit. Il ouvre cette page dans
   votre navigateur ; la leçon est aussi dans l’application, dans « Leçons de ce dossier », puis « Commencer ».
4. Il vous dit en un court message ce qui est prêt et quoi faire ensuite : imprimez le test, votre enfant y répond
   seul, puis envoyez-en les photos. Le storyboard d’abord, une autre allure, une autre voix : seulement si vous le
   demandez.
5. Dans son premier message, il vous dit une seule fois comment avoir une voix naturelle enregistrée : une clé
   gratuite de Google AI Studio (https://aistudio.google.com/apikey, « Create API key », copiez-la), collée sur la
   page Voix de l’application (il vous en donne le lien), pas dans la conversation. Une seule clé sert aux
   films et aux questions lues. Il ne l’attend pas et ne la redemande pas ; sans elle, tout marche avec la voix de
   l’appareil. Une fois la clé là, il refait les films des leçons déjà prêtes avec la voix enregistrée.

## Une leçon prête de la galerie

Pour une leçon des [leçons prêtes](../site/index.html), pas besoin de photos : dites à votre assistant *ouvre les
leçons prêtes*, il ouvre l’application : elles sont dans « Leçons pour la classe de mon enfant ». Puis dites par exemple *fais le film de cette leçon* ou *fais
la page du résumé et la fiche de cette leçon*. Un fichier de leçon téléchargé depuis la galerie ? Glissez-le dans la
conversation.

## Puis la boucle tourne, avec votre assistant

- **Une fiche imprimée :** le résumé, la fiche du test et son corrigé sont prêts à imprimer sur la page de la leçon.
  Il y a aussi la fiche de l’application (« Fiche d’exercices »), ou dites *fais la page du résumé et la fiche* :
  l’assistant fait une page avec le résumé, une nouvelle fiche et son corrigé.
- **Le film de la leçon :** il arrive avec le paquet. Le storyboard d’abord, pour le valider, ou une autre allure
  (tableau, cahier, musée…) ? Dites *fais le film de la leçon* et ce que vous voulez.
- **Corriger avec des photos :** après le test, envoyez les photos de la fiche remplie dans la conversation.
  L’assistant corrige question par question. Ou depuis l’application : « Corriger », photographiez la fiche remplie,
  puis « Envoyer à mon assistant » et « Enregistrer dans un fichier », et glissez le fichier dans la conversation ;
  il écrit sa réponse dans un fichier, à ouvrir dans l’application avec « Ouvrir un fichier ».
- **Un film pour votre enfant et de nouveaux exercices :** avec la correction, l’assistant fait un court film sur ses
  erreurs exactes et des exercices nouveaux, et refait la page de la leçon. Et la boucle continue.
- **S’entraîner sur le téléphone :** dites *connecte le téléphone* (connect the phone), le téléphone sur le même
  Wi-Fi : un code s’affiche, l’application le scanne, puis les fichiers vont sur l’ordinateur et les réponses
  reviennent sans copier-coller.

## Phrases utiles

- Ouvre Study Loop
- Fais une leçon pour mon enfant à partir de ces photos
- Tous les livres et examens sont dans ce dossier, puis : continue la révision
- Fais tout / Fais seulement l’histoire
- Fais un examen blanc d’histoire
- Corrige cette fiche
- Fais le film de la leçon
- Ajoute des questions sur la partie où il se trompe
- Mets à jour Study Loop
- Connecte le téléphone, puis réponds au téléphone

## La prochaine fois

L’application continue de tourner après la conversation, jusqu’au redémarrage de l’ordinateur. La prochaine fois, ouvrez votre assistant (dans
n’importe quel dossier) et dites *ouvre Study Loop*, ou demandez directement : les compétences sont installées et
indiquent à l’assistant le dossier `StudyLoop`. Pour une version plus récente, dites *mets à jour Study Loop* : il la met à jour sans toucher à vos
leçons ni à vos photos.

## Confidentialité

- Votre assistant lit les photos par son service d’IA, comme dans n’importe quel chat.
- Photos et résultats restent dans le dossier `StudyLoop` de votre ordinateur : rien dans le projet ne les envoie ni
  ne les publie.
- Le prénom de l’enfant n’est jamais nécessaire. Les leçons s’adressent à l’élève et ne disent rien de lui.

## Pour les curieux : le faire à la main

C’est ce que fait l’assistant, pour qui veut le faire soi-même dans un terminal (il faut git et Python 3.9 ou plus
récent) :

```bash
git clone https://github.com/studyloopkit/study-loop-kit ~/StudyLoop
cd ~/StudyLoop
python3 slk.py setup                      # toute l’installation : les compétences, puis le contrôle, jusqu’à SETUP OK
python3 slk.py install                    # les compétences, pour Claude Code, Codex, Cursor, Antigravity
python3 slk.py check subjects/<matière>/<unité>/lesson.json
python3 slk.py make subjects/<matière>/<unité>   # tout le paquet : film, PDF, page de la leçon, application
python3 slk.py serve subjects/<matière>   # l’application : http://127.0.0.1:8765/app/
```

L’assistant écrit les leçons dans `subjects/<matière>/<unité>/` et met les fichiers que vous lui donnez dans `inbox/` : git
les ignore, ils ne quittent pas votre ordinateur.

`python3 slk.py install` met les compétences là où chaque assistant les lit : `~/.claude/skills` (Claude Code),
`~/.agents/skills` (Codex, Cursor) et `~/.gemini/config/skills` (Antigravity). Sans elles, il suffit d’ouvrir le
dossier dans l’assistant : il lit `AGENTS.md` (Claude Code lit `CLAUDE.md`).

## In English

## What you need

- A computer with a coding assistant: Claude Code, Codex, Antigravity, Cursor or another. No Study Loop account.
- Don’t have one yet? Install it like any app: [Claude](https://claude.ai/download) (its Code tab),
  [Codex](https://chatgpt.com/codex), [Antigravity](https://antigravity.google) or [Cursor](https://cursor.com).
  Each needs its own account; some need a paid plan.
- Nothing else to prepare. If the computer needs a free tool (like Python), the assistant asks you first, in plain
  words, then installs it itself.

## 1. Open your assistant

Open your assistant on the computer, in a new conversation. No folder to prepare, no command to type. If it asks
which folder to work in, pick Documents (any folder is fine).

## 2. Paste one message

Copy this message with the button, paste it into the conversation and send it:

> Install Study Loop for me from `https://github.com/studyloopkit/study-loop-kit` and follow its `SETUP.md` file, then help me make a lesson for my child.

Your assistant may ask your OK a few times before it downloads or installs something: answer Yes (or Allow). It
explains each step first.

## 3. Give it the book's photos when it asks

Drag the photos of the book pages into the conversation (and the teacher's list if there is one, with the handwritten
notes), or tell it where they are, for example *the photos are in Downloads*. Sort nothing.

**A whole revision?** Put all the books (PDF), the exams and the teacher's list in one folder, and tell your
assistant where it is, for example *everything is in the Revision folder in Downloads*. It sorts everything and plans
the revision from what the exams ask (from the books alone when a subject has no exams), without asking for photos of
what the folder holds. It makes the lessons on the teacher's list first, then asks you once whether to go on (say
*do everything* and it won't ask). For each subject: a mock exam in the real exam's format with its key, a one-page
subject summary, and a writing sheet when the teacher wrote «مكتوبة» (written). All of it is on one revision page it
opens for you.

## What the assistant does

1. It downloads Study Loop into a `StudyLoop` folder on your computer and makes its skills available to your
   assistant, every time.
2. It reads the photos, writes the lesson and the film's words, and checks them until they are right.
3. It makes the lesson's whole pack, with no questions: the lesson in the app, the lesson film with the book's own
   pictures (a recorded voice if a voice key is already there, else the device's voice), the summary and the
   diagnostic test with its key (one question for each part of the lesson, a different kind for each part), as PDF
   files ready to print, and one page for the lesson that brings them together. It opens that page in your browser;
   the lesson is also in the app, under «Lessons in this folder», then «Start».
4. It tells you in one short message what is ready and what to do next: print the test, your child answers it
   alone, then send its photos. The storyboard first, another look, another voice: only if you ask.
5. In its first message it tells you once how to get a natural recorded voice: a free key from Google AI Studio
   (https://aistudio.google.com/apikey, "Create API key", copy it), pasted on the app's Voice page
   (it gives you its link), not in the chat. One key serves the films and the questions read aloud. It
   never waits for it or asks again; without it everything works with the device's voice. Once the key is there, it
   makes the films of the lessons already ready again with the recorded voice.

## A ready lesson from the gallery

For a lesson from the [ready lessons](../site/index.html), no photos are needed: tell your assistant *open the ready
lessons*, and it opens the app: they are under «Lessons for my child’s class». Then say, for example, *make the film of this lesson* or *make the
summary page and the sheet for this lesson*. A lesson file you downloaded from the gallery? Drag it into the
conversation.

## Then the loop goes round, with your assistant

- **A printed sheet:** the summary, the test sheet and its key are ready to print on the lesson's page. There is
  also the app's own sheet («Practice sheet»), or say *make the summary page and the sheet*: the assistant makes one
  page with the summary, a new practice sheet and its key.
- **The lesson film:** it comes with the pack. The storyboard first, to approve, or another look (chalkboard,
  notebook, museum…)? Say *make the lesson film* and what you want.
- **Marks from photos:** after the test, send the photos of the answered sheet in the conversation. The assistant
  marks it number by number. Or from the app: «Mark it», photograph the answered sheet, then «Send to my assistant»
  and «Save as a file», and drag the file into the conversation; it writes its answer in a file you open in the app
  with «Open a file».
- **A film for your child and new practice:** with the marks, the assistant makes a short film on your child's exact
  mistakes and fresh questions, and makes the lesson's page again. And the loop goes on.
- **Practise on the phone:** say *connect the phone* with the phone on the same Wi-Fi: a code shows, the app scans it,
  then files go to the computer and answers come back with no copy and paste.

## Useful sentences

- Open Study Loop
- Make a lesson for my child from these photos
- All the books and exams are in this folder, then: continue the revision
- Do everything / Only history
- Make a mock history exam
- Mark this sheet
- Make the lesson film
- Add questions on the part my child gets wrong
- Update Study Loop
- Connect the phone, then answer the phone

## Next time

The app keeps running after the conversation, until the computer restarts. Next time, open your assistant (in any folder) and say *open
Study Loop*, or just ask: the skills are installed and tell the assistant where the `StudyLoop` folder is. For a
newer version, say *update Study Loop*: it updates it without touching your lessons or photos.

## Privacy

- Your assistant reads the photos through its AI service, as any chat does.
- Photos and results stay in the `StudyLoop` folder on your computer: nothing in the kit sends or publishes them.
- Your child's name is never needed. Lessons speak to the pupil and hold nothing about the child.

## For the curious: doing it by hand

This is what the assistant does, for anyone who wants to do it themselves in a terminal (it needs git and Python 3.9
or newer):

```bash
git clone https://github.com/studyloopkit/study-loop-kit ~/StudyLoop
cd ~/StudyLoop
python3 slk.py setup                      # the whole setup: the skills, then the check, until SETUP OK
python3 slk.py install                    # the skills, for Claude Code, Codex, Cursor, Antigravity
python3 slk.py check subjects/<subject>/<unit>/lesson.json
python3 slk.py make subjects/<subject>/<unit>   # the whole pack: film, PDFs, the lesson's page, the app
python3 slk.py serve subjects/<subject>   # the app: http://127.0.0.1:8765/app/
```

The assistant writes lessons in `subjects/<subject>/<unit>/` and puts the files you give it in `inbox/`: git ignores both,
so they never leave your computer.

`python3 slk.py install` puts the skills where each assistant reads them: `~/.claude/skills` (Claude Code),
`~/.agents/skills` (Codex, Cursor) and `~/.gemini/config/skills` (Antigravity). Without them, opening the folder in
the assistant is enough: it reads `AGENTS.md` (Claude Code reads `CLAUDE.md`).
