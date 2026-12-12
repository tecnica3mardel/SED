# Simulador eléctrico domiciliario

Aplicación web didáctica en español con un banco de circuitos sobre grilla. Incluye cuatro circuitos residenciales de ejemplo, llaves simples, de combinación y de cruz, lámparas y protecciones.

## Uso

Desde la carpeta del proyecto, iniciá un servidor local con `python -m http.server 8000` y abrí `http://localhost:8000` en un navegador moderno. Usá los controles «+», «−» y «Ver todo» para acercar, alejar y encuadrar el esquema; en un teléfono, deslizá un espacio libre del esquema para desplazarte cuando esté ampliado. Arrastrá un componente de la biblioteca al esquema o hacé clic para agregarlo; luego podés moverlo por la grilla. Hacé clic en las llaves o protecciones para accionarlas. Para conectar, elegí un borne, marcá opcionalmente los puntos intermedios del recorrido y elegí el borne de destino; usá «Cancelar trazado» o Escape para descartar el recorrido. Los cables se muestran sobre los componentes para que sus conexiones sigan visibles. Seleccioná un cable para mostrar sus puntos amarillos y arrastrarlos para cambiar la ruta; también podés usar «Curvar cable» o «Enderezar cable». Usá «Quitar cable» o Supr para eliminar el cable seleccionado. Seleccioná un componente y usá «Eliminar componente» o Supr para quitarlo junto con sus conexiones; la alimentación principal no se puede eliminar. La aplicación no requiere dependencias adicionales.

El multímetro permite arrastrar sus puntas roja y negra a bornes o cables para medir tensión alterna o continuidad. La continuidad solo se habilita con los puntos aislados de la alimentación y comprueba conexiones conductoras y contactos ideales, no la resistencia de las cargas. Para corriente, elegí «Corriente en serie» y seleccioná un cable: el instrumento se inserta virtualmente en ese tramo, sin borrar el cable. No conectes un amperímetro real en paralelo; podría causar un cortocircuito. El simulador advierte sobre cortocircuitos ideales, caminos paralelos indeterminados y puntos flotantes.

En modo corriente, «— A» indica que todavía no se seleccionó un cable. Por ejemplo, encendé la luz del dormitorio y seleccioná el cable entre su llave y la lámpara: con la lámpara inicial de 9 W, la lectura aproximada es 0,041 A. La lectura flotante muestra también el tramo seleccionado o el motivo por el que una medición no está disponible.

La lectura también aparece ampliada en un panel flotante sobre el esquema; se oculta junto con el multímetro. Ante una conexión conductora directa entre fase y neutro, aparece una alerta y se abren las termomagnéticas seleccionadas por el modelo didáctico. Si no pueden aislar la falla, la alerta permanece y las cargas no se muestran funcionando. Quitá la conexión defectuosa antes de rearmar; si la falla sigue conectada, la protección vuelve a abrirse.

Desde la biblioteca se pueden agregar tomacorrientes ilustrativos de 220 V con bornes independientes L, N y PE y un símbolo de tierra de protección. Deben conectarse manualmente. PE es una red aislada para comprobar continuidad: el modelo no establece una unión entre neutro y tierra, ni calcula tensión respecto de PE o fallas a tierra. La forma del tomacorriente es ilustrativa, no una indicación de cableado real.

La cocina, el caloventor y el aire acondicionado incluyen una ficha: arrastrala al tomacorriente para enchufarla y fuera de él para desenchufarla. Cada toma admite una ficha. Al enchufar se conectan sus tres contactos L, N y PE; la alimentación y la tierra del toma deben estar conectadas previamente. Los bornes directos de cada artefacto siguen disponibles: si están cableados, el artefacto puede permanecer alimentado aunque se desenchufe la ficha. Las fichas son ilustrativas y el simulador no verifica su capacidad, compatibilidad ni sobrecargas.

Seleccioná una lámpara o carga y editá su potencia nominal en el panel. Las lámparas parten de 9 W; la cocina eléctrica y el caloventor, de 2000 W; y el aire acondicionado, de 1500 W. Son valores didácticos aproximados, no valores universales. Las cargas nuevas se agregan desde la biblioteca y deben conectarse manualmente.

Para ejecutar las pruebas del modelo, necesitás Node.js y podés correr:

```sh
npm test
```

## Publicación de prueba

La demo está publicada en [GitHub Pages](https://tecnica3mardel.github.io/SED/). GitHub Pages sirve los archivos estáticos desde la raíz de la rama de prueba configurada; cada actualización de esa rama inicia un nuevo despliegue y no hace falta compilar la aplicación.

## Alcance y límites

La aplicación representa un modelo conceptual de continuidad eléctrica: la alimentación pasa por un medidor monofásico y un tablero principal con termomagnética bipolar, y llega al tablero seccional con una termomagnética general, un diferencial y una termomagnética compartida por las cuatro luces. Cualquiera de estas protecciones interrumpe los cuatro circuitos. El tablero principal tiene espacio para agregar otra protección desde la biblioteca; hay que conectarla manualmente. Cada circuito controla su propia lámpara; en combinación y cruz, la ruta entre terminales cambia según la posición de las llaves. Las ilustraciones de las protecciones muestran sus posiciones abierta y cerrada. La lámpara tiene un borne lateral en la rosca y otro en el contacto inferior del culote. Los componentes pueden moverse y las conexiones se editan por terminales y puntos de curva.

El multímetro usa una alimentación ideal de 220 V eficaces y modela todas las cargas como resistencias ideales calculadas a partir de su potencia nominal. Esto es una aproximación especialmente limitada para equipos como el aire acondicionado. La representación encendida/apagada de las cargas usa conexiones directas a fase y neutro y no representa el brillo ni el funcionamiento de cargas en serie. Las lecturas no sustituyen procedimientos ni mediciones reales.

El esquema no está a escala ni modela consumo de energía, fallas reales, conductores, calibres ni el comportamiento completo de una instalación. La selección de protecciones ante un cortocircuito usa caminos conductores ideales, no calcula corriente de falla, curvas de disparo, selectividad ni funcionamiento del diferencial. No detecta fallas a tierra. El medidor es una representación visual de paso: no mide energía, y sus bornes son didácticos, no instrucciones de conexión del equipo real. Las llaves se representan como gráficos SVG estilizados; las protecciones cambian su imagen de estado, pero su respuesta eléctrica es didáctica y simplificada. Los colores de los trazos solo ayudan a distinguir conexiones de la maqueta; no declaran identificación normativa.

Es material educativo y no reemplaza asesoramiento profesional, documentación técnica ni certificación de instalaciones. No se presentan valores ni requisitos como conformes a una normativa.

## Referencias normativas futuras

Antes de incorporar reglas a la simulación, cada una debe verificarse contra una fuente oficial vigente y revisarse por personal competente. Esto incluye consultar la edición aplicable de AEA 90364 y las reglamentaciones locales correspondientes a la jurisdicción. Registrar la fuente, edición/fecha, alcance y responsable de revisión junto a cada regla. Hasta contar con esa verificación, el simulador no afirma conformidad normativa.

## Instalación trifásica
El simulador incluye alimentación trifásica 3F+N (L1, L2, L3 y neutro), medidor trifásico y módulos **tetrapolares** (termomagnética 4P y diferencial 4P) con cuatro polos que se abren y cierran juntos. Cada fase se muestra con un color distinto en los cables (solo para distinguir trazos en la maqueta; no identifica conductores según normativa).

- **Desde el CAD:** si el proyecto del CAD está en modo trifásico, el enlace a SED arma el tablero con principal 4P, general 4P y diferencial 4P (con los calibres del cuadro de cargas) y cada termomagnética bipolar toma su fase (R, S o T) del diferencial. El descriptor `#cad=` admite `sistema: "tri"`, `general`, `diferencial` y `fase` por circuito (ver `src/import-cad.js`). Los descriptores anteriores siguen armando el tablero monofásico.
- **Manual:** en la biblioteca, «Termomagnética 4P» y «Diferencial 4P» se agregan como cualquier protección.
- **Fallas:** unir dos fases, o una fase con el neutro, es un cortocircuito y dispara una protección. El multímetro mide ≈ 220 V entre fase y neutro y ≈ 381 V entre fases (modelo ideal con tres fuentes desfasadas 120°).

