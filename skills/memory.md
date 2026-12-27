# Память проекта: Разделение index.html на модули

## Цель
Разделить текущий одиночный `index.html` на 4 файла:
1. `index.html` — HTML-структура и загрузка скриптов.
2. `data.js` — Массив `definitions` и данные текстур.
3. `texture.js` — Функции создания процедурных текстур и геометрий.
4. `main.js` — Логика 3D-сцены, камеры, орбит и управления.

## Технические ограничения (критичные)
- ❌ **Запрещено** использовать `fetch()`, `JSON` и `type="module"`.
- ✅ **Разрешено** только теги `<script src="...">` внизу `body`.
- ✅ **Сохранить** 100% функциональности и дизайна.

## Архитектура
- `data.js`:
  - Массив `definitions`.
  - Препарирование `data.js` в `window.definitions` для доступа в `main.js`.
- `texture.js`:
  - Функции `createSurface`, `createGlowTexture`, `createNebula`, `createAtmosphere`, `createRing`.
  - `textureCanvases`, `textures`, `glowTexture`, `starGeometry`, `starMaterial`, `stars` как глобальные переменные.
- `main.js`:
  - Основная инициализация: рендер, камера, сцена, контоллеры.
  - Использование данных из `window` (`definitions`, `textures`, `glowTexture`, `stars`).
  - Анимационный цикл, обработка событий, управление состоянием.

## Примечания
- Всё процедурное генерирование сохраняется внутри `texture.js`.
- `main.js` содержит логику сцены и взаимодействия.
- `index.html` становится чистым HTML-шаблоном.
