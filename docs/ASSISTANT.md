# Start with your AI assistant on a computer

With a coding assistant (Claude Code, Codex, Antigravity, Cursor…) you start at once, with no copy and paste: nothing
else to install for the kit and no Study Loop account, only your assistant and Python 3.9 or newer. The assistant
works in the kit's folder on your computer.

<div dir="rtl">

## بالعربية

## ما تحتاجون إليه

- حاسوب عليه مساعد برمجي يعمل داخل مجلّد: Claude Code أو Codex أو Antigravity أو Cursor، أو غيرها.
- **Python 3.9 أو أحدث**، ليتحقّق المساعد من الدرس ويشغّل التطبيق على الحاسوب. هو موجود في أغلب حواسيب Mac وLinux؛
  على Windows ثبّتوه من python.org. يستطيع المساعد أن يتحقّق بنفسه: `python3 --version`.
  دون Python يكتب المساعد الدرس أيضًا، وتفتحونه في التطبيق («وَصَلَني دَرْس»).
- لا شيء آخر يُثبَّت للمشروع، ولا حساب فيه: يكفي مساعدكم وPython. أفلام MP4 وحدها تحتاج إلى أدوات أخرى (Chrome وNode
  وffmpeg)، وهي اختيارية.

## 1. احصلوا على المجلّد

- نزّلوا المشروع: [تنزيل ZIP](https://github.com/studyloopkit/study-loop-kit/archive/refs/heads/main.zip)، ثمّ
  فكّوا ضغطه. يصير مجلّدًا اسمه `study-loop-kit-main`.
- أو بـ git:

```bash
git clone https://github.com/studyloopkit/study-loop-kit
```

## 2. افتحوا المجلّد في مساعدكم

- **Claude Code:** في الطرفيّة ادخلوا المجلّد ثمّ شغّلوا `claude`. يقرأ ملفّ `CLAUDE.md`.
- **Codex:** في الطرفيّة ادخلوا المجلّد ثمّ شغّلوا `codex`. يقرأ ملفّ `AGENTS.md`.
- **Antigravity أو Cursor:** افتحوا المجلّد (Open Folder). يقرأ كلاهما ملفّ `AGENTS.md` في المجلّد المفتوح.

الملفّان يقولان الشيء نفسه: ابدأ بمهارة `skills/study-loop/SKILL.md`. لا شيء آخر يُضبط.

اختياريّ: `python3 slk.py install` يجعل مهارات المشروع متاحة في كلّ مجلّد لـ Claude Code وCodex وCursor.
لا حاجة إليه في Antigravity: يكفيه `AGENTS.md`. ولتظهر المهارات في قائمة Antigravity أيضًا، انسخوها إلى
`.agents/skills/` في هذا المجلّد، حيث يبحث عنها، وأعيدوا الأمر بعد كلّ تحديث للمشروع:

```bash
python3 slk.py install --project . --only agents --copy
```

## 3. ضعوا الصور في `inbox/` وقولوا جملة واحدة

ضعوا في المجلّد [`inbox/`](../inbox/README.md) صور صفحات الكتاب، وصورة قائمة المعلّم إن وُجدت (مع ملاحظاته بخطّ اليد).
لا ترتّبوا شيئًا: المساعد يفعل. ثمّ اكتبوا له:

> اِصنعْ درسًا لطفلي من الصور في `inbox/`

## 4. المساعد يكتب الدرس ويشغّل التطبيق

1. يقرأ الصور، ويحتفظ بما يلزم في `subjects/<المادّة>/` (مجلّد خاصّ يبقى على حاسوبكم).
2. يكتب ملفّ درس واحدًا، ويتحقّق منه بـ `python3 slk.py check` حتّى يقول `OK`.
3. يشغّل التطبيق على الحاسوب (أو يطلب منكم تشغيله في طرفيّة):

```bash
python3 slk.py serve subjects/<المادّة>
```

   افتحوا العنوان الذي يعطيكم (`http://127.0.0.1:8765/app/`)، تجدوا الدرس في «دُروسٌ في هذا المُجَلَّد». كلّ جواب
   يُكتب أيضًا في `evidence.jsonl` داخل ذلك المجلّد، على حاسوبكم فقط.

## درس جاهز من المعرض

لدرس من [الدروس الجاهزة](../site/index.html) لا حاجة إلى الصور:

- شغّلوا `python3 slk.py serve subjects/<المادّة>` (أو اطلبوا ذلك من المساعد): الدروس الجاهزة التي في المشروع تظهر
  في التطبيق نفسه. أو نزّلوا ملفّ الدرس من المعرض وضعوه في `inbox/`.
- ثمّ قولوا لمساعدكم مثلًا *اصنع فيلم هذا الدرس* أو *اصنع صفحة الملخّص والورقة لهذا الدرس*.

## ثمّ تدور الحلقة، والمساعد معكم

- **ورقة مطبوعة:** ورقة التطبيق نفسه («وَرَقَةُ تَدْريب»). أو قولوا *اصنع صفحة الملخّص والورقة*: يكتب المساعد بـ
  `python3 slk.py summary` صفحة فيها الملخّص وورقة تدرّب وتصحيحها، تُطبع PDF من المتصفّح.
- **فيلم الدرس:** قولوا *اصنع فيلم الدرس*. يكتب المساعد مخطّطًا تعتمدونه (`slk.py storyboard`)، ثمّ صفحة الفيلم
  (`slk.py video`) بمظهر تختارونه: سبورة، دفتر، متحف…
- **تصحيح الأجوبة بالصور:** في التطبيق «تَصْحيحُها» ثمّ صوّروا الورقة المحلولة، ثمّ «أَرْسِلْ إِلى مُساعِدي» ثمّ
  «حِفْظٌ في مِلَفّ». ضعوا الملفّ في `inbox/` وقولوا *انظر في `inbox/`*. يصحّح المساعد سؤالًا سؤالًا، ويكتب جوابه
  في ملفّ تفتحونه في التطبيق بـ «فَتْحُ مِلَفّ».
- **فيلم لطفلكم وتمارين جديدة:** حين تصل الأخطاء، يطلب التطبيق فيلمًا قصيرًا على أخطاء طفلكم بالضبط وتمارين جديدة.
  بالطريقة نفسها: ملفّ من التطبيق في `inbox/`، وجملة *انظر في `inbox/`*. والحلقة تستمرّ.
- **التدرّب على الهاتف:** قولوا *صِلِ الهاتِف* (connect the phone) والهاتف على شبكة Wi-Fi نفسها: يظهر رمز يمسحه
  التطبيق، ثمّ تصل الملفّات إلى الحاسوب وتعود الأجوبة دون نسخ ولصق.

## جمل مفيدة

- اِصنعْ درسًا لطفلي من الصور في `inbox/`
- انظر في `inbox/`
- اصنع فيلم الدرس
- أضف أسئلة على الجزء الذي يخطئ فيه
- صِلِ الهاتِف، ثمّ أَجِبِ الهاتِف

## الخصوصية

- يقرأ مساعدكم الصور عبر خدمته للذكاء الاصطناعي، كما في أيّ محادثة.
- في المجلّد تبقى الصور والنتائج في `inbox/` و`subjects/`، على حاسوبكم: لا شيء في المشروع يُرسلها أو ينشرها.
- لا حاجة إلى اسم طفلكم. الدروس تخاطب التلميذ(ة) ولا تحمل أيّ معلومة عنه.

</div>

## En français

## Ce qu’il faut

- Un ordinateur avec un assistant de code qui travaille dans un dossier : Claude Code, Codex, Antigravity, Cursor ou
  un autre.
- **Python 3.9 ou plus récent**, pour que l’assistant vérifie la leçon et lance l’application sur l’ordinateur. Il est
  déjà là sur la plupart des Mac et Linux ; sous Windows, installez-le depuis python.org. L’assistant peut vérifier
  lui-même : `python3 --version`. Sans Python, il écrit quand même la leçon, que vous ouvrez dans l’application
  (« J’ai reçu une leçon »).
- Rien d’autre à installer pour le kit, aucun compte Study Loop : seulement votre assistant et Python. Seuls les films
  MP4 demandent d’autres outils (Chrome, Node, ffmpeg), et ils sont facultatifs.

## 1. Récupérez le dossier

- Téléchargez le projet : [Télécharger le ZIP](https://github.com/studyloopkit/study-loop-kit/archive/refs/heads/main.zip),
  puis décompressez-le. Cela donne un dossier `study-loop-kit-main`.
- Ou avec git :

```bash
git clone https://github.com/studyloopkit/study-loop-kit
```

## 2. Ouvrez le dossier dans votre assistant

- **Claude Code :** dans le terminal, entrez dans le dossier et lancez `claude`. Il lit `CLAUDE.md`.
- **Codex :** dans le terminal, entrez dans le dossier et lancez `codex`. Il lit `AGENTS.md`.
- **Antigravity ou Cursor :** ouvrez le dossier (Open Folder). Les deux lisent `AGENTS.md` dans le dossier ouvert.

Les deux fichiers disent la même chose : commence par la compétence `skills/study-loop/SKILL.md`. Rien d’autre à
régler.

Facultatif : `python3 slk.py install` rend les compétences du projet disponibles dans tous les dossiers pour Claude
Code, Codex et Cursor. Inutile pour Antigravity : `AGENTS.md` lui suffit. Pour voir aussi les compétences dans la liste
d’Antigravity, copiez-les dans `.agents/skills/` de ce dossier, où il les cherche, et refaites-le après chaque mise à
jour du kit :

```bash
python3 slk.py install --project . --only agents --copy
```

## 3. Déposez les photos dans `inbox/` et dites une phrase

Mettez dans le dossier [`inbox/`](../inbox/README.md) les photos des pages du livre, et la liste de la maîtresse s’il y
en a une (avec ses notes à la main). Ne triez rien : l’assistant s’en charge. Puis écrivez-lui :

> Fais une leçon pour mon enfant à partir des photos dans `inbox/`

## 4. L’assistant écrit la leçon et lance l’application

1. Il lit les photos et garde ce qu’il faut dans `subjects/<matière>/` (un dossier privé, qui reste sur votre ordinateur).
2. Il écrit un seul fichier de leçon et le vérifie avec `python3 slk.py check` jusqu’à `OK`.
3. Il lance l’application sur l’ordinateur (ou vous demande de la lancer dans un terminal) :

```bash
python3 slk.py serve subjects/<matière>
```

   Ouvrez l’adresse qu’il donne (`http://127.0.0.1:8765/app/`) : la leçon est dans « Leçons de ce dossier ». Chaque
   réponse est aussi écrite dans `evidence.jsonl` de ce dossier, sur votre ordinateur seulement.

## Une leçon prête de la galerie

Pour une leçon des [leçons prêtes](../site/index.html), pas besoin de photos :

- Lancez `python3 slk.py serve subjects/<matière>` (ou demandez-le à l’assistant) : les leçons prêtes du kit
  apparaissent dans l’application elle-même. Ou téléchargez le fichier de la leçon depuis la galerie et déposez-le
  dans `inbox/`.
- Puis dites à votre assistant, par exemple *fais le film de cette leçon* ou *fais la page du résumé et la fiche de
  cette leçon*.

## Puis la boucle tourne, avec votre assistant

- **Une fiche imprimée :** la fiche de l’application (« Fiche d’exercices »). Ou dites *fais la page du résumé et la
  fiche* : avec `python3 slk.py summary`, l’assistant fait une page avec le résumé, une fiche et son corrigé, à
  imprimer en PDF depuis le navigateur.
- **Le film de la leçon :** dites *fais le film de la leçon*. L’assistant écrit un plan que vous validez
  (`slk.py storyboard`), puis la page du film (`slk.py video`) dans le style choisi : tableau, cahier, musée…
- **Corriger avec des photos :** dans l’application, « Corriger », photographiez la fiche remplie, puis
  « Envoyer à mon assistant » et « Enregistrer dans un fichier ». Déposez le fichier dans `inbox/` et dites *regarde dans
  `inbox/`*. L’assistant corrige question par question et écrit sa réponse dans un fichier, à ouvrir dans
  l’application avec « Ouvrir un fichier ».
- **Un film pour votre enfant et de nouveaux exercices :** quand les erreurs sont là, l’application demande un court
  film sur ses erreurs exactes et des exercices nouveaux. De la même façon : un fichier de l’application dans
  `inbox/`, et *regarde dans `inbox/`*. Et la boucle continue.
- **S’entraîner sur le téléphone :** dites *connecte le téléphone* (connect the phone), le téléphone sur le même
  Wi-Fi : un code s’affiche, l’application le scanne, puis les fichiers vont sur l’ordinateur et les réponses
  reviennent sans copier-coller.

## Phrases utiles

- Fais une leçon pour mon enfant à partir des photos dans `inbox/`
- Regarde dans `inbox/`
- Fais le film de la leçon
- Ajoute des questions sur la partie où il se trompe
- Connecte le téléphone, puis réponds au téléphone

## Confidentialité

- Votre assistant lit les photos par son service d’IA, comme dans n’importe quel chat.
- Dans le dossier, photos et résultats restent dans `inbox/` et `subjects/`, sur votre ordinateur : rien dans le
  projet ne les envoie ni ne les publie.
- Le prénom de l’enfant n’est jamais nécessaire. Les leçons s’adressent à l’élève et ne disent rien de lui.

## In English

## What you need

- A computer with a coding assistant that works inside a folder: Claude Code, Codex, Antigravity, Cursor or another.
- **Python 3.9 or newer**, so the assistant can check the lesson and start the app on the computer. It is already on
  most Mac and Linux computers; on Windows, install it from python.org. The assistant can check for you:
  `python3 --version`. Without Python it still writes the lesson, and you open it in the app («I received a lesson»).
- Nothing else to install for the kit and no Study Loop account: only your assistant and Python. Only MP4 films need
  more tools (Chrome, Node, ffmpeg), and they are optional.

## 1. Get the folder

- Download the project: [Download ZIP](https://github.com/studyloopkit/study-loop-kit/archive/refs/heads/main.zip),
  then unzip it. You get a folder named `study-loop-kit-main`.
- Or with git:

```bash
git clone https://github.com/studyloopkit/study-loop-kit
```

## 2. Open the folder in your assistant

- **Claude Code:** in a terminal, go into the folder and run `claude`. It reads `CLAUDE.md`.
- **Codex:** in a terminal, go into the folder and run `codex`. It reads `AGENTS.md`.
- **Antigravity or Cursor:** open the folder (Open Folder). Both read `AGENTS.md` in the folder you open.

The two files say the same thing: start with the `skills/study-loop/SKILL.md` skill. Nothing else to set up.

Optional: `python3 slk.py install` makes the kit's skills available in every folder for Claude Code, Codex and
Cursor. Antigravity does not need it: `AGENTS.md` is enough. To see the skills in Antigravity's own list as well, copy
them to this folder's `.agents/skills/`, where it looks, and do it again after each update of the kit:

```bash
python3 slk.py install --project . --only agents --copy
```

## 3. Put the photos in `inbox/` and say one sentence

Put photos of the book pages in the [`inbox/`](../inbox/README.md) folder, and the teacher's list if there is one
(with the handwritten notes). Sort nothing: the assistant does. Then tell it:

> Make a lesson for my child from the photos in `inbox/`

## 4. The assistant writes the lesson and starts the app

1. It reads the photos and keeps what it needs in `subjects/<subject>/` (a private folder that stays on your computer).
2. It writes one lesson file and checks it with `python3 slk.py check` until it says `OK`.
3. It starts the app on the computer (or asks you to start it in a terminal):

```bash
python3 slk.py serve subjects/<subject>
```

   Open the address it gives you (`http://127.0.0.1:8765/app/`): the lesson is under «Lessons in this folder». Each
   answer is also written to `evidence.jsonl` in that folder, on your computer only.

## A ready lesson from the gallery

For a lesson from the [ready lessons](../site/index.html), no photos are needed:

- Run `python3 slk.py serve subjects/<subject>` (or ask the assistant to): the kit's ready lessons show in the app
  itself. Or download the lesson's file from the gallery and put it in `inbox/`.
- Then tell your assistant, for example, *make the film of this lesson* or *make the summary page and the sheet for
  this lesson*.

## Then the loop goes round, with your assistant

- **A printed sheet:** the app's own sheet («Practice sheet»). Or say *make the summary page and the sheet*: with
  `python3 slk.py summary` the assistant makes one page with the summary, a practice sheet and its key, printed to PDF
  from the browser.
- **The lesson film:** say *make the lesson film*. The assistant writes an outline for you to approve
  (`slk.py storyboard`), then the film page (`slk.py video`) in the look you pick: chalkboard, notebook, museum…
- **Marks from photos:** in the app, «Mark it», photograph the answered sheet, then «Send to my assistant» and
  «Save as a file». Put the file in `inbox/` and say *look in `inbox/`*. The assistant marks it number by number and
  writes its answer in a file you open in the app with «Open a file».
- **A film for your child and new practice:** once the mistakes are in, the app asks for a short film on your child's
  exact mistakes and fresh questions. The same way: a file from the app in `inbox/`, and *look in `inbox/`*.
  And the loop goes on.
- **Practise on the phone:** say *connect the phone* with the phone on the same Wi-Fi: a code shows, the app scans it,
  then files go to the computer and answers come back with no copy and paste.

## Useful sentences

- Make a lesson for my child from the photos in `inbox/`
- Look in `inbox/`
- Make the lesson film
- Add questions on the part my child gets wrong
- Connect the phone, then answer the phone

## Privacy

- Your assistant reads the photos through its AI service, as any chat does.
- In the folder, photos and results stay in `inbox/` and `subjects/`, on your computer: nothing in the kit sends or
  publishes them.
- Your child's name is never needed. Lessons speak to the pupil and hold nothing about the child.
