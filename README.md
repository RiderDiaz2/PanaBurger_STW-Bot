# PanaBurger
<p align="center">
  <img width="222" height="222" alt="panaburgerlogocolor" src="https://github.com/user-attachments/assets/494c66ff-0e70-462a-a95c-23b6168dfb67" />
</p>
Menú digital responsive para PanaBurger, desarrollado con HTML, CSS y JavaScript sin dependencias externas.

Permite explorar el catálogo, seleccionar productos, indicar cantidades y notas, gestionar un pedido y enviarlo a un chat de Telegram.

## Características

- Categorías: hamburguesas, perros calientes, almuerzos, heladería y bebidas.
- Detalle de productos con imagen, ingredientes, precio, disponibilidad y valoraciones.
- Carrito con cantidades, notas individuales y cálculo del total.
- Identificación de mesa manual o mediante el parámetro `?mesa=`.
- Estado de apertura calculado según el horario de `America/Caracas`.
- Diseño adaptable para móviles, tablets y escritorio.
- Pantalla de bienvenida y hojas de detalle animadas.

## Tecnologías

- HTML5
- CSS3
- JavaScript
- API de Telegram Bot

## Ejecutar localmente

No requiere instalación de paquetes ni proceso de compilación.

Desde la raíz del repositorio:

```bash
python3 -m http.server 8080
```

Abre `http://localhost:8080/src/` en el navegador.

## Estructura

```text
src/
├── index.html        # Interfaz principal
├── css/
│   └── style.css     # Estilos y diseño responsive
├── js/
│   ├── menuData.js   # Información del restaurante y catálogo
│   └── script.js     # Carrito, interfaz y envío de pedidos
└── images/           # Productos y recursos gráficos
```

## Configuración del menú

El restaurante y el catálogo se administran desde `src/js/menuData.js`:

- `RESTAURANT_INFO`: nombre, ubicación, zona horaria y horario semanal.
- `MENU_CATEGORIES`: categorías visibles en el menú.
- `MENU_ITEMS`: productos, precios, imágenes, ingredientes y disponibilidad.

Para marcar un producto como agotado, cambia su propiedad `available` a `false`.

## Mesa

El número de mesa puede ingresarse desde el pedido o enviarse en la URL:

```text
http://localhost:8080/src/?mesa=12
```

## Configuración de Telegram

La integración se encuentra en `src/js/script.js`, dentro de `TELEGRAM_CONFIG`.

```javascript
const TELEGRAM_CONFIG = {
  BOT_TOKEN: "...",
  CHAT_ID: "...",
};
```

> ⚠️ No publiques el token real del bot en un repositorio público ni lo expongas directamente en código del navegador. Para producción, utiliza una función serverless o API propia que conserve el token en el servidor y que envíe los mensajes a Telegram.

## Desarrollo

Los cambios realizados en HTML, CSS o JavaScript se reflejan al recargar el navegador. Si se ejecuta desde una plataforma de alojamiento estático, publicar el contenido de `src/` como raíz del sitio permite abrir el menú directamente.
