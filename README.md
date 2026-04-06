# File Organizer

CLI-застосунок на Node.js для аналізу директорій, пошуку дублікатів, сортування файлів по категоріях та очищення старих файлів.

## Можливості

- `scan` — рекурсивно сканує директорію та показує статистику
- `duplicates` — знаходить дублікати за SHA-256 хешем
- `organize` — копіює файли у папки за категоріями
- `cleanup` — знаходить та видаляє старі файли

Проєкт використовує бібліотеку `commander` для побудови CLI-інтерфейсу.`

## Структура проєкту

```text
file-organizer/
├── package.json
├── .gitignore
├── README.md
├── file-organizer.js
└── lib/
    ├── utils.js
    ├── scanner.js
    ├── duplicates.js
    ├── organizer.js
    └── cleanup.js
```

## Команди

CLI побудований через `commander`, тому команди, опції та валідація аргументів описані явно в `file-organizer.js`.

### 1. Scan

```bash
node file-organizer.js scan /path/to/directory
```

Або:

```bash
npm run scan -- /path/to/directory
```

Показує:

- загальну кількість файлів
- сумарний розмір
- статистику по розширеннях
- розподіл за віком
- топ-3 найбільших файли
- найстаріший файл

### 2. Duplicates

```bash
node file-organizer.js duplicates /path/to/directory
```

Або:

```bash
npm run duplicates -- /path/to/directory
```

Показує:

- групи файлів з однаковим SHA-256 хешем
- повні шляхи до копій
- витрачений простір

### 3. Organize

```bash
node file-organizer.js organize /source/directory --output /target/directory
```

Або:

```bash
npm run organize -- /source/directory --output /target/directory
```

Категорії:

- Documents
- Images
- Archives
- Code
- Videos
- Other

Особливості:

- оригінальні файли не видаляються
- файли до 10 MB копіюються через `fs.copyFile()`
- файли від 10 MB копіюються через streams + `pipeline()`
- при конфлікті назв додається суфікс `(1)`, `(2)` і так далі

### 4. Cleanup

Dry run режим(показує файли, які будуть видалені):

```bash
node file-organizer.js cleanup /path/to/directory --older-than 90
```

Фактичне видалення:

```bash
node file-organizer.js cleanup /path/to/directory --older-than 90 --confirm
```

Або:

```bash
npm run cleanup -- /path/to/directory --older-than 90 --confirm
```

Показує:

- список файлів старших за вказану кількість днів
- сумарну кількість та розмір
- dry run без видалення, якщо не передано `--confirm`

## Архітектура

Кожна команда реалізована окремим класом, який наслідується від `EventEmitter`:

- `Scanner`
- `DuplicateFinder`
- `Organizer`
- `Cleanup`

Події використовуються для:

- оновлення прогрес-бару
- показу результатів у реальному часі
- відокремлення логіки обробки від логіки відображення

## Обробка помилок

Для файлових операцій використано `try...catch`. Підтримуються зрозумілі повідомлення для:

- `ENOENT`
- `EACCES`
- інших неочікуваних помилок

## Приклад перевірки

```bash
npm run scan -- ./test-folder
npm run duplicates -- ./test-folder
npm run organize -- ./test-folder --output ./organized
npm run cleanup -- ./test-folder --older-than 30
npm run cleanup -- ./test-folder --older-than 30 --confirm
```
