/* =========================================================================
   Simulador: Manejo de peticiones HTTP
   Desarrollo de Aplicaciones Móviles · Módulo 3 · Temática 3
   Fundación Universitaria Konrad Lorenz
   ========================================================================= */
import {
  AlertTriangle, Braces, Clock, Code2, Download, FileJson, Pencil, Send, Smartphone, Trash2, WifiOff,
} from 'lucide-react'
import { Callout, Codigo, Interactivo, Pasos, Prosa, Tabla, Tarjetas, definirSimulador } from '@/konrad'
import { LaboratorioHttp } from '@/simulaciones/http/LaboratorioHttp'
import { ExploradorHttp } from '@/simulaciones/http/ExploradorHttp'
import { SimuladorFutureBuilder } from '@/simulaciones/http/SimuladorFutureBuilder'
import { VisorJson } from '@/simulaciones/http/VisorJson'
import { crearEjercicioHttp } from '@/simulaciones/http/EjercicioHttp'
import { pantallaPendientes } from '@/simulaciones/http/TelefonoPendientes'
import { DiagnosticoInspector, solucionDiagnostico, validarDiagnostico } from '@/simulaciones/http/DiagnosticoInspector'
import { EJEMPLOS } from '@/datos/ejemplos'
import { RETOS } from '@/datos/retos'
import { H1_GET, H2_LISTA, H3_POST, H4_PUT, H5_DELETE, K1_MODELO, K2_LEER, K3_CREAR, K4_ACTUALIZAR, K5_FLUJO, SALIDA_CASO } from '@/datos/ejercicios'

const ej = (d: typeof H1_GET) => crearEjercicioHttp(d)
const caso = (d: typeof H1_GET) => crearEjercicioHttp(d, { telefono: pantallaPendientes, tituloApp: 'Konrad Pendientes' })

function MaquetaApp() {
  return (
    <div className="telefono" role="img" aria-label="Maqueta de la app Konrad Pendientes con la lista de tareas de la estudiante">
      <div className="telefono-pantalla">
        <div className="telefono-barra"><span>Konrad Pendientes</span><span>9:41</span></div>
        <div className="telefono-app">
          <div className="telefono-card"><span>Entregar el taller de widgets</span><strong>Hecha</strong></div>
          <div className="telefono-card"><span>Repasar async y await</span><strong>Pendiente</strong></div>
          <div className="telefono-card"><span>Instalar el paquete http</span><strong>Hecha</strong></div>
          <div className="telefono-total"><span>GET /todos?userId=7</span><span>200 OK</span></div>
        </div>
      </div>
    </div>
  )
}

const RECETA_FETCH = `Future<Album> fetchAlbum() async {
  final response = await http.get(
    Uri.parse('https://jsonplaceholder.typicode.com/albums/1'),
    headers: {'Accept': 'application/json'},
  );

  if (response.statusCode == 200) {
    return Album.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  } else {
    throw Exception('Failed to load album');
  }
}`

export default definirSimulador({
  id: 'peticiones-http-konrad',
  versionContenido: 1,
  asignatura: 'Desarrollo de Aplicaciones Móviles',
  unidad: 'Módulo 3 · Temática 3',
  titulo: 'Manejo de peticiones HTTP',
  subtitulo: 'Conecta tu app con un servidor: obtén datos con GET, envíalos con POST, actualízalos con PUT y elimínalos con DELETE. Escribe Dart real contra una API simulada y mira cada petición viajar.',
  duracion: '120–150 min',
  nivel: 'Intermedio',

  secciones: [
    /* =================== CONTEXTO =================== */
    {
      id: 'contexto', tipo: 'contexto', etiqueta: 'Contexto', titulo: 'Contexto',
      objetivos: [
        'Describir una petición y una respuesta HTTP (método, URL, cabeceras, cuerpo y código de estado) e interpretar los códigos 2xx, 4xx y 5xx.',
        <>Escribir funciones asíncronas con <code>Future</code>, <code>async</code> y <code>await</code>, y predecir el orden en que se ejecuta el código.</>,
        <>Obtener datos con <code>http.get</code>, validar el <code>statusCode</code> y convertir el JSON en objetos con <code>jsonDecode</code> y <code>factory fromJson</code>.</>,
        <>Crear, actualizar y eliminar recursos con <code>http.post</code>, <code>http.put</code> y <code>http.delete</code>, enviando las cabeceras y el cuerpo JSON correctos.</>,
        <>Manejar fallos (códigos de error, JSON inválido, sin conexión, tiempo de espera) con excepciones, sin devolver <code>null</code>.</>,
        <>Conectar las peticiones con la interfaz (<code>initState</code>, <code>setState</code>, <code>FutureBuilder</code>) e integrar el CRUD en una clase de servicio.</>,
      ],
      prerrequisitos: [
        <>Clases, constructores <code>const</code> con parámetros nombrados <code>required</code> y <code>factory</code> (Módulo 1).</>,
        <>Null safety (<code>?</code>, <code>??</code>, <code>!</code>) y excepciones (<code>throw</code>, <code>try</code>/<code>catch</code>).</>,
        <><code>StatefulWidget</code> y <code>setState</code>.</>,
      ],
      contenido: (
        <>
          <h3>¿Por qué tu app necesita la red?</h3>
          <div className="contexto-grid">
            <Prosa>
              <p>
                Casi ninguna app vive sola: las notas, los horarios, el carrito de compras o los mensajes están en un
                <strong> servidor</strong>. La app (el <strong>cliente</strong>) le hace <strong>peticiones</strong> y el servidor
                contesta con <strong>respuestas</strong>. Entre una y otra pasa <strong>tiempo</strong>, y a veces las cosas fallan.
              </p>
              <p>
                En este simulador construyes la lógica de red de <strong>Konrad Pendientes</strong>, la app de tareas de una
                estudiante (la usuaria 7). Al final tu código leerá, creará, actualizará y borrará sus tareas en el servidor.
              </p>
            </Prosa>
            <MaquetaApp />
          </div>
          <Tarjetas items={[
            { icono: Download, titulo: 'El paquete http', texto: 'La forma recomendada de hacer peticiones en Dart y Flutter: http.get, http.post, http.put, http.delete.' },
            { icono: FileJson, titulo: 'JSON, el idioma común', texto: 'Servidor y app intercambian texto JSON; dart:convert lo traduce a Map y List.' },
            { icono: Clock, titulo: 'La respuesta llega después', texto: 'Por eso todo es Future, async y await: la pantalla no se congela mientras espera.' },
            { icono: WifiOff, titulo: 'Las cosas fallan', texto: 'Códigos 404 y 500, JSON inválido, sin conexión: tu app debe responder a todo.' },
          ]} />
          <Callout variante="info" titulo="Cómo funciona este simulador">
            El código Dart se ejecuta en tu navegador con un <strong>evaluador propio</strong>. Las peticiones a
            <code> https://jsonplaceholder.typicode.com</code> (el servicio que usan las recetas de Flutter) las responde un
            <strong> servidor simulado</strong> con datos en español, latencia configurable y fallos a voluntad. Nada sale a internet,
            así que puedes repetir todo lo que quieras. El mismo código funciona en un proyecto Flutter real contra el servicio
            verdadero; solo cambian los datos.
          </Callout>
          <Callout variante="alerta" titulo="Diferencias con el JSONPlaceholder real">
            Los datos están en español y <code>/todos</code> tiene 50 tareas (el real tiene 200). Un PUT o DELETE sobre un id que
            no existe responde 404 (el real responde 500 o 200) y un JSON mal formado responde 400. Con <strong>persistencia</strong>
            apagada, el servidor no guarda nada, igual que el real.
          </Callout>
        </>
      ),
    },

    /* =================== TEORÍA =================== */
    {
      id: 'http-json', tipo: 'teoria', etiqueta: 'HTTP y JSON', titulo: 'Anatomía de una petición HTTP y del JSON',
      descripcion: 'Antes de escribir código, conoce las piezas que viajan entre la app y el servidor.',
      contenido: (
        <>
          <Pasos items={[
            { titulo: 'La petición', texto: <><strong>Método</strong> (qué quieres hacer), <strong>URL</strong> (sobre qué recurso), <strong>cabeceras</strong> (datos sobre el mensaje) y, a veces, un <strong>cuerpo</strong> (los datos que envías).</> },
            { titulo: 'La respuesta', texto: <>Un <strong>código de estado</strong> (cómo salió), cabeceras y un cuerpo, casi siempre en JSON.</> },
          ]} />
          <Tabla encabezados={['Método', 'Operación', 'Éxito en las recetas', 'Lleva cuerpo']} filas={[
            [<code>GET</code>, 'Leer (obtener)', <code>200 OK</code>, 'No'],
            [<code>POST</code>, 'Crear', <code>201 Created</code>, 'Sí'],
            [<code>PUT</code>, 'Reemplazar (actualizar)', <code>200 OK</code>, 'Sí'],
            [<code>PATCH</code>, 'Modificar algunos campos', <code>200 OK</code>, 'Sí'],
            [<code>DELETE</code>, 'Eliminar', <><code>200 OK</code> con <code>{'{}'}</code></>, 'No'],
          ]} />
          <Tabla encabezados={['Código', 'Familia', 'Significado']} filas={[
            [<code>200</code>, '2xx éxito', 'OK: todo salió bien'],
            [<code>201</code>, '2xx éxito', 'Created: se creó el recurso'],
            [<code>400</code>, '4xx error del cliente', 'Bad Request: la petición está mal formada'],
            [<code>404</code>, '4xx error del cliente', 'Not Found: el recurso no existe'],
            [<code>500</code>, '5xx error del servidor', 'Internal Server Error: falló el servidor'],
          ]} />
          <h3>Cabeceras clave</h3>
          <Prosa><p><code>Content-Type: application/json; charset=UTF-8</code> dice qué <em>envías</em>; <code>Accept: application/json</code> dice qué <em>aceptas</em>. En el paquete <code>http</code> se escriben como un <code>Map&lt;String, String&gt;</code>.</p></Prosa>
          <h3>De JSON a Dart y de vuelta</h3>
          <Tabla encabezados={['JSON', 'Dart (con jsonDecode)']} filas={[
            [<code>{'{ ... }'}</code>, <code>Map&lt;String, dynamic&gt;</code>],
            [<code>[ ... ]</code>, <code>List&lt;dynamic&gt;</code>],
            [<><code>3500</code> / <code>3500.0</code></>, <><code>int</code> / <code>double</code></>],
            [<code>"texto"</code>, <code>String</code>],
            [<><code>true</code>, <code>false</code>, <code>null</code></>, <><code>bool</code> y <code>null</code></>],
          ]} />
          <Codigo lenguaje="dart" titulo="dart:convert" codigo={`import 'dart:convert';\n\nfinal datos = jsonDecode('{"id": 1}') as Map<String, dynamic>; // texto → Map\nfinal texto = jsonEncode({'title': 'Hola'});                 // Map → texto\nfinal uri = Uri.parse('https://jsonplaceholder.typicode.com/todos?userId=7');`} />
          <Callout variante="alerta" titulo="Error frecuente: int no es double">
            <code>{'{"precio": 3500}'}</code> se decodifica como <code>int</code>. Si tu modelo espera <code>double</code>, conviértelo con
            <code> (json['precio'] as num).toDouble()</code>.
          </Callout>
          <Interactivo titulo="Explorador HTTP: arma una petición y mírala viajar" icono={Send}>
            <ExploradorHttp />
          </Interactivo>
          <Interactivo titulo="Laboratorio: JSON y Uri en Dart" icono={Code2}>
            <LaboratorioHttp ejemplos={EJEMPLOS['http-json'] ?? []} reto={RETOS['http-json']} idReto="http-json" alto="300px" />
          </Interactivo>
        </>
      ),
    },
    {
      id: 'async', tipo: 'teoria', etiqueta: 'Future y async/await', titulo: 'Future, async y await: la respuesta llega después',
      descripcion: 'Una petición tarda. Dart lo expresa con Future y te deja esperar sin congelar la app.',
      contenido: (
        <>
          <Pasos items={[
            { titulo: 'Future<T>', texto: <>Un valor (o un error) que estará disponible <strong>después</strong>. Empieza pendiente y se completa con un valor o con un error.</> },
            { titulo: 'async', texto: <>Marca una función que trabaja con esperas. Siempre devuelve un <code>Future</code> (<code>Future&lt;void&gt;</code> si no devuelve nada).</> },
            { titulo: 'await', texto: <>Pausa <strong>esa función</strong> (no la app) hasta que el Future se complete y te entrega el valor. Solo funciona dentro de una función <code>async</code>.</> },
            { titulo: 'Hasta el primer await', texto: <>Una función async corre de inmediato hasta su primer <code>await</code>; ahí devuelve el control a quien la llamó.</> },
          ]} />
          <Codigo lenguaje="dart" titulo="la forma básica" codigo={`Future<String> consultarNota() async {\n  await Future.delayed(const Duration(milliseconds: 800)); // simula la red\n  return '4.5';\n}\n\nFuture<void> main() async {   // void main() async también compila\n  final nota = await consultarNota();\n  print('Tu nota: $nota');\n}`} />
          <Callout variante="alerta" titulo="Error frecuente: olvidar await">
            Sin <code>await</code> tienes un <code>Future&lt;String&gt;</code>, no un <code>String</code>: <code>print</code> muestra
            <code> Instance of 'Future&lt;String&gt;'</code> y acceder a sus miembros no compila. El simulador te sugiere el <code>await</code> que falta.
          </Callout>
          <Callout variante="info" titulo="Versiones">
            <code>async</code>/<code>await</code> existe desde Dart 1.9; los tipos no anulables como <code>Future&lt;String&gt;</code> dependen de null safety (Dart 2.12+). Los ejemplos usan Dart 3.14.
          </Callout>
          <Interactivo titulo="Laboratorio: observa el orden en la pestaña Tiempo" icono={Clock}>
            <LaboratorioHttp ejemplos={EJEMPLOS.async ?? []} reto={RETOS.async} idReto="async" />
          </Interactivo>
        </>
      ),
    },
    {
      id: 'get', tipo: 'teoria', etiqueta: 'GET: obtener datos', titulo: 'GET: obtener datos de internet',
      descripcion: 'La receta base de la documentación. Todo lo demás (POST, PUT, DELETE) son variaciones de esta.',
      contenido: (
        <>
          <h3>1. Agregar el paquete http</h3>
          <Codigo lenguaje="bash" titulo="terminal" codigo={'flutter pub add http'} />
          <Codigo lenguaje="dart" titulo="lib/main.dart" codigo={`import 'dart:async';\nimport 'dart:convert';\n\nimport 'package:http/http.dart' as http;\nimport 'package:material_ui/material_ui.dart';`} />
          <Callout variante="info" titulo="¿material_ui o flutter/material?">
            Las recetas actuales (Flutter 3.50) importan los widgets Material desde el paquete <code>material_ui</code>
            (<code>flutter pub add material_ui</code>). Los proyectos y tutoriales anteriores usan
            <code> import 'package:flutter/material.dart';</code>, que trae los mismos widgets (<code>MaterialApp</code>, <code>Text</code>,
            <code> FutureBuilder</code>…). Usa el que indique la versión de Flutter de tu proyecto.
          </Callout>
          <Prosa><p>El prefijo <code>as http</code> evita choques de nombres: escribes <code>http.get</code>, <code>http.Response</code>. No uses <code>dart:io</code> ni <code>dart:html</code> directamente para HTTP: dependen de la plataforma.</p></Prosa>
          <Tabla encabezados={['Plataforma', 'Permiso necesario']} filas={[
            ['Android', <code>{'<uses-permission android:name="android.permission.INTERNET" />'}</code>],
            ['macOS', <><code>com.apple.security.network.client</code> = <code>true</code> en <code>DebugProfile.entitlements</code> y <code>Release.entitlements</code></>],
          ]} />
          <Callout variante="alerta" titulo="Error frecuente en Android">
            Sin el permiso <code>INTERNET</code>, la app suele funcionar en modo <em>debug</em> pero no en la versión <em>release</em> que instalan los usuarios.
          </Callout>
          <h3>2 y 3. Pedir los datos y convertirlos</h3>
          <Codigo lenguaje="dart" titulo="la receta" codigo={RECETA_FETCH} />
          <Pasos items={[
            { titulo: 'await http.get(Uri.parse(...))', texto: <>Devuelve un <code>Future&lt;http.Response&gt;</code>; con await obtienes la <code>Response</code> (<code>statusCode</code>, <code>body</code>, <code>headers</code>).</> },
            { titulo: 'Revisar el statusCode', texto: <>Solo con <code>200</code> el cuerpo trae el álbum.</> },
            { titulo: 'Decodificar y convertir', texto: <><code>jsonDecode(response.body) as Map&lt;String, dynamic&gt;</code> y luego <code>Album.fromJson(...)</code> (detalle en «Modelos»).</> },
            { titulo: 'Si no es 200: lanzar', texto: <>Incluso con 404 se lanza una excepción. <strong>Nunca</strong> se devuelve <code>null</code>.</> },
          ]} />
          <h3>4 y 5. Llamarla una vez y mostrarla con FutureBuilder</h3>
          <Codigo lenguaje="dart" titulo="estado del widget" codigo={`class _MyAppState extends State<MyApp> {\n  late Future<Album> futureAlbum;\n\n  @override\n  void initState() {\n    super.initState();\n    futureAlbum = fetchAlbum(); // una sola vez\n  }\n  // build() usa FutureBuilder<Album>(future: futureAlbum, builder: ...)\n}`} />
          <Callout variante="clave" titulo="¿Por qué no en build()?">
            Flutter llama a <code>build()</code> cada vez que la vista cambia (rotar, cambiar el tema, un <code>setState</code>). Si la petición está
            ahí, se repite en cada reconstrucción. En <code>initState()</code> (o <code>didChangeDependencies()</code>) se hace una vez y el Future queda guardado.
          </Callout>
          <Interactivo titulo="FutureBuilder simulado: provoca cada estado" icono={Smartphone}>
            <SimuladorFutureBuilder />
          </Interactivo>
          <Interactivo titulo="Laboratorio GET" icono={Download}>
            <LaboratorioHttp ejemplos={EJEMPLOS.get ?? []} reto={RETOS.get} idReto="get" />
          </Interactivo>
        </>
      ),
    },
    {
      id: 'modelos', tipo: 'teoria', etiqueta: 'Modelos y fromJson', titulo: 'Modelos: de JSON a objetos con fromJson',
      descripcion: 'Un Map<String, dynamic> es incómodo y propenso a errores; un Album tipado no.',
      contenido: (
        <>
          <Pasos items={[
            { titulo: 'response.body', texto: <><code>String</code>: el texto que llegó.</> },
            { titulo: 'jsonDecode(...)', texto: <><code>dynamic</code>: Dart no sabe qué forma tiene.</> },
            { titulo: 'as Map<String, dynamic>', texto: <>le dices qué forma esperas (si no la tiene, falla en ejecución).</> },
            { titulo: 'Album.fromJson(...)', texto: <><code>Album</code>: un objeto tipado y validado.</> },
          ]} />
          <Codigo lenguaje="dart" titulo="la forma de la documentación (Dart 3.0+)" codigo={`factory Album.fromJson(Map<String, dynamic> json) {\n  return switch (json) {\n    {'userId': int userId, 'id': int id, 'title': String title} => Album(\n      userId: userId,\n      id: id,\n      title: title,\n    ),\n    _ => throw const FormatException('Failed to load album.'),\n  };\n}`} />
          <Prosa>
            <p>
              Es un constructor <code>factory</code> porque puede <strong>lanzar</strong> en vez de construir. La expresión <code>switch</code> compara el
              mapa con un <strong>patrón de mapa</strong>: el patrón es <em>abierto</em> (ignora claves extra) y no coincide si falta una clave o si el
              tipo no es el indicado. Entonces se usa el caso <code>_</code>, que lanza <code>FormatException</code>. Sin el caso <code>_</code> el
              <code> switch</code> no compila: un patrón de mapa no cubre todos los mapas posibles.
            </p>
          </Prosa>
          <Codigo lenguaje="dart" titulo="alternativas" codigo={`// Clásica: falla con TypeError si un tipo no coincide\nAlbum(id: json['id'] as int, title: json['title'] as String);\n\n// if-case con un solo patrón\nif (json case {'id': int id}) print(id);\n\n// Lista JSON → List<Album>\n(jsonDecode(body) as List<dynamic>)\n    .map((e) => Album.fromJson(e as Map<String, dynamic>))\n    .toList();`} />
          <Callout variante="alerta" titulo="Errores frecuentes">
            <code>as List&lt;Map&lt;String, dynamic&gt;&gt;</code> sobre el resultado de <code>jsonDecode</code> falla en ejecución: es un
            <code> List&lt;dynamic&gt;</code> (convierte cada elemento o usa <code>.cast&lt;...&gt;()</code>). Y <code>double precio</code> no coincide con un entero JSON: usa <code>num</code>.
          </Callout>
          <Callout variante="info" titulo="Para modelos grandes">
            El paquete <code>json_serializable</code> genera <code>fromJson</code> y <code>toJson</code> automáticamente. Para pocos campos, los patrones son claros y suficientes.
          </Callout>
          <Interactivo titulo="Visor JSON → Dart: qué claves coinciden" icono={Braces}>
            <VisorJson />
          </Interactivo>
          <Interactivo titulo="Laboratorio de modelos" icono={Code2}>
            <LaboratorioHttp ejemplos={EJEMPLOS.modelos ?? []} reto={RETOS.modelos} idReto="modelos" />
          </Interactivo>
        </>
      ),
    },
    {
      id: 'post', tipo: 'teoria', etiqueta: 'POST: enviar datos', titulo: 'POST: enviar datos al servidor',
      descripcion: 'Es GET más tres cambios: otro método, una cabecera y un cuerpo JSON.',
      contenido: (
        <>
          <Codigo lenguaje="dart" titulo="createAlbum" codigo={`Future<Album> createAlbum(String title) async {\n  final response = await http.post(\n    Uri.parse('https://jsonplaceholder.typicode.com/albums'),\n    headers: <String, String>{\n      'Content-Type': 'application/json; charset=UTF-8',\n    },\n    body: jsonEncode(<String, String>{'title': title}),\n  );\n\n  if (response.statusCode == 201) {\n    return Album.fromJson(jsonDecode(response.body) as Map<String, dynamic>);\n  } else {\n    throw Exception('Failed to create album.');\n  }\n}`} />
          <Tabla encabezados={['', 'GET', 'POST']} filas={[
            ['Función', <code>http.get</code>, <code>http.post</code>],
            ['Cabecera', 'opcional (Accept)', <code>Content-Type: application/json; charset=UTF-8</code>],
            ['Cuerpo', '—', <code>jsonEncode({'{...}'})</code>],
            ['Éxito', <code>200</code>, <code>201 Created</code>],
            ['Respuesta', 'el recurso', 'el recurso creado con su id nuevo (101)'],
          ]} />
          <h3>En la interfaz</h3>
          <Codigo lenguaje="dart" titulo="TextField + botón" codigo={`Future<Album>? _futureAlbum; // null: aún no se envía nada\n\nElevatedButton(\n  onPressed: () {\n    setState(() {\n      _futureAlbum = createAlbum(_controller.text);\n    });\n  },\n  child: const Text('Create Data'),\n)\n// body: _futureAlbum == null ? buildColumn() : buildFutureBuilder()`} />
          <Callout variante="alerta" titulo="Tres errores frecuentes">
            Comparar con <code>200</code> (el éxito de POST es <code>201</code>). Olvidar <code>Content-Type</code>: el servidor ignora el cuerpo y responde
            solo <code>{'{"id": 101}'}</code>, así que <code>fromJson</code> falla. Enviar el <code>Map</code> sin <code>jsonEncode</code>: el paquete lo manda
            como formulario o, con <code>Content-Type</code> JSON, lanza <code>StateError</code>.
          </Callout>
          <Interactivo titulo="Laboratorio POST: revisa la pestaña Red" icono={Send}>
            <LaboratorioHttp ejemplos={EJEMPLOS.post ?? []} reto={RETOS.post} idReto="post" />
          </Interactivo>
        </>
      ),
    },
    {
      id: 'put', tipo: 'teoria', etiqueta: 'PUT: actualizar', titulo: 'PUT: actualizar datos',
      descripcion: 'El id del recurso viaja en la ruta y el cuerpo lleva la nueva versión.',
      contenido: (
        <>
          <Codigo lenguaje="dart" titulo="updateAlbum" codigo={`Future<Album> updateAlbum(String title) async {\n  final response = await http.put(\n    Uri.parse('https://jsonplaceholder.typicode.com/albums/1'),\n    headers: <String, String>{\n      'Content-Type': 'application/json; charset=UTF-8',\n    },\n    body: jsonEncode(<String, String>{'title': title}),\n  );\n\n  if (response.statusCode == 200) {\n    return Album.fromJson(jsonDecode(response.body) as Map<String, dynamic>);\n  } else {\n    throw Exception('Failed to update album.');\n  }\n}`} />
          <Pasos items={[
            { titulo: 'Primero obtener', texto: <>La receta llama a <code>fetchAlbum()</code> en <code>initState</code> para mostrar el título actual.</> },
            { titulo: 'Luego actualizar', texto: <>El botón <em>Update Data</em> hace <code>setState(() {'{'} _futureAlbum = updateAlbum(_controller.text); {'}'})</code>.</> },
            { titulo: 'Éxito = 200', texto: 'La respuesta trae el recurso actualizado.' },
          ]} />
          <Callout variante="info" titulo="PUT vs PATCH (ampliación)">
            <code>PUT</code> <strong>reemplaza</strong> el recurso con lo que envías: lo que no mandes se pierde. <code>http.patch</code> modifica solo los campos
            enviados. Con objetos inmutables, un método <code>copyWith</code> crea la versión modificada para enviarla completa.
          </Callout>
          <Interactivo titulo="Laboratorio PUT" icono={Pencil}>
            <LaboratorioHttp ejemplos={EJEMPLOS.put ?? []} reto={RETOS.put} idReto="put" />
          </Interactivo>
        </>
      ),
    },
    {
      id: 'delete', tipo: 'teoria', etiqueta: 'DELETE: eliminar', titulo: 'DELETE: eliminar datos',
      descripcion: 'Sin cuerpo, con el id en la ruta; el servidor responde 200 y un JSON vacío.',
      contenido: (
        <>
          <Codigo lenguaje="dart" titulo="deleteAlbum" codigo={`Future<Album> deleteAlbum(String id) async {\n  final http.Response response = await http.delete(\n    Uri.parse('https://jsonplaceholder.typicode.com/albums/$id'),\n    headers: <String, String>{\n      'Content-Type': 'application/json; charset=UTF-8',\n    },\n  );\n\n  if (response.statusCode == 200) {\n    return Album.empty(); // llega {}: no devuelvas null\n  } else {\n    throw Exception('Failed to delete album.');\n  }\n}\n\nclass Album {\n  int? id;\n  String? title;\n\n  Album({this.id, this.title});\n\n  Album.empty();\n  // factory Album.fromJson(...) igual que antes\n}`} />
          <Prosa>
            <p>
              Para poder devolver un álbum «vacío», la receta cambia <code>Album</code> a campos <strong>anulables</strong> y agrega el constructor con nombre
              <code> Album.empty()</code>. La interfaz muestra <code>Text(snapshot.data?.title ?? 'Deleted')</code> y el <code>builder</code> revisa
              <code> snapshot.connectionState == ConnectionState.done</code> antes de mirar los datos.
            </p>
          </Prosa>
          <Callout variante="clave" titulo="Ojo con la documentación">
            El texto de la receta dice que se usa <code>Album.fromJson()</code> tras borrar, pero el código usa <code>Album.empty()</code>. Con <code>{'{}'}</code>,
            <code> fromJson</code> lanzaría <code>FormatException</code>: el patrón no encuentra las claves. Compruébalo en el laboratorio.
          </Callout>
          <Interactivo titulo="FutureBuilder simulado: Delete Data Example" icono={Smartphone}>
            <SimuladorFutureBuilder modo="delete" />
          </Interactivo>
          <Interactivo titulo="Laboratorio DELETE" icono={Trash2}>
            <LaboratorioHttp ejemplos={EJEMPLOS.delete ?? []} reto={RETOS.delete} idReto="delete" />
          </Interactivo>
        </>
      ),
    },
    {
      id: 'errores', tipo: 'teoria', etiqueta: 'Errores y fallos', titulo: 'Errores y fallos de red',
      descripcion: 'Una app profesional no se queda girando ni se cierra: informa y permite reintentar.',
      contenido: (
        <>
          <Tabla encabezados={['Qué pasó', 'Cómo lo ves en Dart', 'Qué hacer']} filas={[
            ['El servidor respondió con error (4xx, 5xx)', <><code>response.statusCode != 200</code></>, <>Lanza tu excepción (<code>throw Exception(...)</code> o una propia)</>],
            ['No hubo respuesta (sin red, host inexistente)', <><code>http.ClientException</code></>, <>Captúrala con <code>on http.ClientException</code></>],
            ['La respuesta no es lo esperado', <><code>FormatException</code> (de <code>jsonDecode</code> o de <code>fromJson</code>)</>, <>Captúrala y muestra un mensaje claro</>],
            ['Tarda demasiado', <><code>.timeout(Duration)</code> → <code>TimeoutException</code></>, <>Requiere <code>import 'dart:async';</code></>],
          ]} />
          <Codigo lenguaje="dart" titulo="estructura" codigo={`try {\n  final album = await fetchAlbum().timeout(const Duration(seconds: 5));\n  print(album.title);\n} on http.ClientException {\n  print('Sin conexión');\n} on TimeoutException {\n  print('El servidor tardó demasiado');\n} on FormatException {\n  print('Respuesta inválida');\n} catch (e) {\n  print('Otro error: $e'); // el más general va al final\n}`} />
          <Callout variante="clave" titulo="La regla de las cuatro recetas">
            Lanzar, no devolver <code>null</code>. La interfaz decide qué mostrar con <code>snapshot.hasError</code>. Una excepción propia
            (<code>class ApiException implements Exception</code>) puede llevar el <code>statusCode</code> para decidir, por ejemplo, si reintentar.
          </Callout>
          <Callout variante="info" titulo="Para seguir">
            <code>RetryClient</code> (<code>package:http/retry.dart</code>) reintenta respuestas 503, y un <code>http.Client</code> inyectado permite probar con
            <code> MockClient</code>. No los ejecuta este simulador; pruébalos en tu proyecto.
          </Callout>
          <Interactivo titulo="Laboratorio de fallos: cambia el panel del servidor" icono={AlertTriangle}>
            <LaboratorioHttp ejemplos={EJEMPLOS.errores ?? []} reto={RETOS.errores} idReto="errores" />
          </Interactivo>
        </>
      ),
    },

    /* =================== PRÁCTICA 1 =================== */
    {
      id: 'practica-conceptos', tipo: 'practica', etiqueta: 'Práctica 1: analiza', titulo: 'Práctica 1: analiza peticiones y respuestas',
      descripcion: 'Predice qué hace el código y diagnostica peticiones. Si te atascas, pide una pista.',
      actividades: [
        {
          id: 'p1', tipo: 'opcion-multiple', puntos: 10,
          enunciado: <p>Un <code>POST</code> a <code>/albums</code> crea el álbum correctamente. ¿Con qué código compara <code>createAlbum</code> para considerarlo un éxito?</p>,
          opciones: [<code>200</code>, <code>201</code>, <code>204</code>, 'Cualquier código entre 200 y 299'],
          correcta: 1,
          retroalimentacion: { 0: '200 es el éxito de GET, PUT y DELETE en las recetas.', 3: 'Sería razonable en otra API, pero la receta compara exactamente con 201.' },
          pistas: ['Es de la familia 2xx.', 'Su frase es «Created».'],
          explicacion: <p>Crear un recurso responde <code>201 Created</code>. Si comparas con 200, la función lanzaría la excepción aunque el álbum sí se creó.</p>,
        },
        {
          id: 'p2', tipo: 'emparejar', puntos: 15,
          enunciado: 'Relaciona cada método con su operación y su respuesta de éxito en las recetas.',
          pares: [
            [<code>GET</code>, 'Leer un recurso · 200 con el recurso'],
            [<code>POST</code>, 'Crear un recurso · 201 con el id nuevo'],
            [<code>PUT</code>, 'Reemplazar un recurso · 200 con la versión nueva'],
            [<code>DELETE</code>, 'Eliminar un recurso · 200 con {}'],
          ],
          pistas: ['Piensa en el CRUD: crear, leer, actualizar, eliminar.', 'Solo crear tiene un código distinto de 200.'],
          explicacion: <p>Los cuatro métodos cubren el CRUD. Todos responden 200 salvo POST (201), y DELETE devuelve un JSON vacío.</p>,
        },
        {
          id: 'p3', tipo: 'ordenar', puntos: 15,
          enunciado: <p>Ordena los pasos de <code>fetchAlbum()</code> cuando la respuesta es correcta.</p>,
          elementos: [
            <>Esperar la respuesta: <code>await http.get(Uri.parse(...))</code></>,
            <>Revisar <code>response.statusCode == 200</code></>,
            <>Decodificar: <code>jsonDecode(response.body) as Map&lt;String, dynamic&gt;</code></>,
            <>Convertir: <code>Album.fromJson(...)</code></>,
            <>Devolver el <code>Album</code> (el Future se completa con él)</>,
          ],
          pistas: ['No se puede decodificar algo que aún no llega.', 'Primero se valida el código; solo después se interpreta el cuerpo.'],
          explicacion: <p>Esperar, validar, decodificar, convertir y devolver. Si el código no es 200, en lugar de decodificar se lanza la excepción.</p>,
        },
        {
          id: 'p4', tipo: 'seleccion-multiple', puntos: 15,
          enunciado: <><p>Dentro de una función <code>async</code> alguien escribe:</p><Codigo lenguaje="dart" codigo={"final r = http.get(Uri.parse('https://jsonplaceholder.typicode.com/albums/1'));"} /><p>¿Qué afirmaciones son ciertas?</p></>,
          opciones: [
            <><code>r</code> es un <code>Future&lt;http.Response&gt;</code></>,
            <><code>r.statusCode</code> no compila</>,
            <>Con <code>final r = await http.get(...)</code>, <code>r</code> sería un <code>http.Response</code></>,
            'La app se congela hasta que llega la respuesta',
            <><code>r</code> vale <code>null</code> hasta que llega la respuesta</>,
          ],
          correctas: [0, 1, 2],
          pistas: ['¿Qué tipo devuelve http.get?', 'Un Future nunca bloquea la app, y no es null: es un valor pendiente.'],
          explicacion: <p>Sin <code>await</code>, <code>r</code> es el Future (pendiente, no null). El Future no tiene <code>statusCode</code>; <code>await</code> lo «abre» y entrega la <code>Response</code>. Nada se congela.</p>,
        },
        {
          id: 'p5', tipo: 'respuesta-corta', puntos: 10,
          enunciado: <><p>¿Qué imprime este programa? Escribe las letras en orden, separadas por espacios.</p><Codigo lenguaje="dart" codigo={`Future<void> cargar() async {\n  print('B');\n  await Future.delayed(const Duration(seconds: 1));\n  print('D');\n}\n\nvoid main() {\n  print('A');\n  cargar();\n  print('C');\n}`} /></>,
          aceptadas: ['A B C D', 'ABCD', 'A, B, C, D', 'A,B,C,D'],
          placeholder: 'Ejemplo: X Y Z',
          pistas: ['Una función async corre de inmediato hasta su primer await.', 'Cuando cargar() se pausa, main sigue con la siguiente línea.'],
          explicacion: <p><code>A</code>, luego <code>cargar()</code> imprime <code>B</code> y se pausa en el <code>await</code>; <code>main</code> sigue e imprime <code>C</code>; un segundo después se reanuda y sale <code>D</code>.</p>,
        },
        {
          id: 'p6', tipo: 'verdadero-falso', puntos: 10,
          enunciado: <p>Si el servidor responde 404, <code>fetchAlbum</code> debe devolver <code>null</code> para que el <code>FutureBuilder</code> muestre el mensaje de error.</p>,
          correcta: false,
          pistas: [<>¿Cuándo es true <code>snapshot.hasError</code>?</>, 'Con null, hasData es false y hasError también: ¿qué rama del builder se ejecuta?'],
          explicacion: <p>Falso. Con <code>null</code> ni <code>hasData</code> ni <code>hasError</code> son true y el indicador gira para siempre. Hay que <strong>lanzar</strong> una excepción para que <code>hasError</code> sea true.</p>,
        },
        {
          id: 'p7', tipo: 'opcion-multiple', puntos: 10,
          enunciado: <><p>Tras <code>DELETE /albums/1</code> el servidor responde <code>200</code> con el cuerpo <code>{'{}'}</code>. ¿Qué pasa con esta línea?</p><Codigo lenguaje="dart" codigo={'return Album.fromJson(jsonDecode(response.body) as Map<String, dynamic>);'} /></>,
          opciones: [
            <>Lanza <code>FormatException</code>: el patrón no encuentra <code>id</code> ni <code>title</code></>,
            'Devuelve un Album con id 0 y título vacío',
            <>Devuelve <code>null</code></>,
            'No compila',
          ],
          correcta: 0,
          retroalimentacion: { 1: 'Dart no inventa valores por defecto: el caso _ lanza la excepción.', 3: 'Compila sin problema; el fallo ocurre al ejecutar.' },
          pistas: ['Mira el caso _ del switch de fromJson.', '¿Qué claves tiene {}?'],
          explicacion: <p>El mapa vacío no coincide con el patrón, así que se usa el caso <code>_</code>, que lanza <code>FormatException</code>. Por eso la receta devuelve <code>Album.empty()</code>.</p>,
        },
        {
          id: 'p8', tipo: 'personalizada', puntos: 10, titulo: 'Diagnóstico en el inspector', etiquetaTipo: 'Simulación',
          enunciado: <p>El inspector capturó tres peticiones que terminaron en error. Ábrelas (pestañas <em>Petición</em> y <em>Respuesta</em>) y elige la causa de cada una.</p>,
          componente: DiagnosticoInspector,
          validar: validarDiagnostico,
          solucion: solucionDiagnostico,
          pistas: ['Compara las cabeceras de A con las de C.', 'Mira la URL de B y el código que recibió C.'],
          explicacion: <p>A se envió con <code>text/plain</code> y el servidor solo devolvió <code>{'{"id": 101}'}</code>. B fue a <code>/albums/id</code> (404) porque no se interpoló el id. C sí recibió <code>201</code>, pero el código esperaba 200.</p>,
        },
      ],
    },

    /* =================== PRÁCTICA 2 =================== */
    {
      id: 'practica-codigo', tipo: 'practica', etiqueta: 'Práctica 2: programa', titulo: 'Práctica 2: programa peticiones',
      descripcion: 'Escribe las funciones de red. Comprobar las ejecuta contra el servidor simulado en varios escenarios y revisa las peticiones que envías.',
      contenido: (
        <Callout variante="tip" titulo="Cómo se evalúa">
          Las pruebas ocultas llaman a tus funciones con distintos escenarios del servidor (normal, 404, 500, sin conexión) y revisan el
          <strong> método, la ruta, las cabeceras y el cuerpo</strong> de cada petición. Ejecutar no cuenta como intento: usa la pestaña <em>Red</em> para revisar lo que envías.
        </Callout>
      ),
      actividades: [
        {
          id: 'h1', tipo: 'personalizada', puntos: 15, titulo: 'Leer un post', etiquetaTipo: 'Código Dart',
          enunciado: <><p>Completa:</p><ul><li><code>Post.fromJson</code> con <code>switch (json)</code> y un patrón de mapa: claves <code>id</code>, <code>title</code> → <code>titulo</code>, <code>body</code> → <code>cuerpo</code>; caso <code>_</code> que lanza <code>FormatException</code>.</li><li><code>Future&lt;Post&gt; obtenerPost(int id)</code>: GET a <code>/posts/$id</code>; con 200 devuelve el post y con otro código lanza una <code>Exception</code>.</li></ul></>,
          ...ej(H1_GET),
          pistas: ["El patrón: {'id': int id, 'title': String titulo, 'body': String cuerpo} => Post(...).", <>La función sigue la receta: <code>await http.get(Uri.parse('https://jsonplaceholder.typicode.com/posts/$id'))</code>, revisar el código, convertir o lanzar.</>],
          explicacion: <p>Es la receta GET aplicada a otro recurso: el modelo valida la forma del JSON y la función decide entre convertir y lanzar según el código.</p>,
        },
        {
          id: 'h2', tipo: 'personalizada', puntos: 20, titulo: 'Álbumes de un usuario', etiquetaTipo: 'Código Dart',
          enunciado: <p>Completa <code>Future&lt;List&lt;String&gt;&gt; titulosDeAlbumes(int usuarioId)</code>: GET a <code>/albums</code> con el parámetro de consulta <code>userId</code>, y devuelve solo los títulos. Si el código no es 200, lanza una <code>Exception</code>.</p>,
          ...ej(H2_LISTA),
          pistas: [<>Arma la URL con <code>Uri.https('jsonplaceholder.typicode.com', '/albums', {'{'}'userId': '$usuarioId'{'}'})</code> (los valores de la consulta son String).</>, <>La respuesta es una lista: <code>(jsonDecode(response.body) as List&lt;dynamic&gt;).map((e) =&gt; (e as Map&lt;String, dynamic&gt;)['title'] as String).toList()</code>.</>],
          explicacion: <p>Una respuesta de colección se decodifica como <code>List&lt;dynamic&gt;</code>; cada elemento se convierte por separado. <code>Uri.https</code> codifica la consulta por ti.</p>,
        },
        {
          id: 'h3', tipo: 'personalizada', puntos: 20, titulo: 'Publicar un post', etiquetaTipo: 'Código Dart',
          enunciado: <p>Completa <code>Future&lt;Post&gt; publicarPost(int usuarioId, String titulo, String cuerpo)</code>: POST a <code>/posts</code> con la cabecera <code>Content-Type: application/json; charset=UTF-8</code> y el cuerpo JSON <code>{'{'}userId, title, body{'}'}</code>. Con <code>201</code> devuelve <code>Post.fromJson(...)</code>; si no, lanza una <code>Exception</code>.</p>,
          ...ej(H3_POST),
          pistas: ['POST = GET + headers + body + 201.', <><code>body: jsonEncode({'{'}'userId': usuarioId, 'title': titulo, 'body': cuerpo{'}'})</code></>],
          explicacion: <p>Sin la cabecera el servidor ignoraría el cuerpo; sin <code>jsonEncode</code> el paquete enviaría un formulario. El 201 confirma que se creó.</p>,
        },
        {
          id: 'h4', tipo: 'personalizada', puntos: 20, titulo: 'Renombrar un álbum', etiquetaTipo: 'Código Dart',
          enunciado: <p>Completa <code>Future&lt;Album&gt; renombrarAlbum(int id, String titulo)</code>: PUT a <code>/albums/$id</code> con la cabecera JSON y el cuerpo <code>{'{'}'title': titulo{'}'}</code>. Con <code>200</code> devuelve el álbum; si no (por ejemplo, 404), lanza una <code>Exception</code>.</p>,
          ...ej(H4_PUT),
          pistas: ['El id va en la ruta: interpólalo en la URL.', <>Usa <code>http.put(...)</code> con <code>headers</code> y <code>body: jsonEncode({'{'}'title': titulo{'}'})</code>; éxito = 200.</>],
          explicacion: <p>PUT identifica el recurso por la ruta y envía la nueva versión. Un id inexistente responde 404 y tu función lo convierte en excepción.</p>,
        },
        {
          id: 'h5', tipo: 'personalizada', puntos: 25, titulo: 'Eliminar con mensajes', etiquetaTipo: 'Código Dart',
          enunciado: <><p>Completa <code>Future&lt;String&gt; eliminarConMensaje(int id)</code> (DELETE a <code>/posts/$id</code>) para que devuelva:</p><ul><li><code>Post 4 eliminado</code> si responde 200 (con el id real),</li><li><code>El post 999 no existe</code> si responde 404,</li><li><code>Error del servidor (500)</code> con cualquier otro código (el código real),</li><li><code>Sin conexión: intenta más tarde</code> si hay <code>ClientException</code>.</li></ul></>,
          ...ej(H5_DELETE),
          pistas: [<>Envuelve la petición en <code>try {'{'} ... {'}'} on http.ClientException {'{'} return ...; {'}'}</code>.</>, 'Dentro del try, decide con if según response.statusCode (200, 404 y el resto).'],
          explicacion: <p>Separar «hubo respuesta con error» (código) de «no hubo respuesta» (<code>ClientException</code>) permite mostrar mensajes útiles a la persona usuaria.</p>,
        },
      ],
    },

    /* =================== CASO PRÁCTICO =================== */
    {
      id: 'caso-practico', tipo: 'practica', etiqueta: 'Caso práctico', eyebrow: 'Caso integrador', grupo: 'Caso práctico',
      titulo: 'Konrad Pendientes: el CRUD completo',
      descripcion: 'Integra GET, POST, PUT, DELETE, modelos y manejo de errores en cinco pasos. Cada paso trae la solución del anterior.',
      contenido: (
        <>
          <Callout variante="clave" titulo="El encargo">
            La estudiante 7 guarda sus tareas en el servidor. Construye el <strong>modelo</strong> <code>Tarea</code>, una excepción
            <code> ApiException</code> y una clase de servicio <code>TareasApi</code> con las cuatro operaciones. En este caso el servidor
            tiene <strong>persistencia activada</strong> y 300 ms de latencia: lo que crees, cambies o borres se queda. El teléfono muestra la app actualizándose con cada respuesta.
          </Callout>
          <Pasos items={[
            { titulo: 'Paso 1 · Modelo', texto: <><code>Tarea</code> con <code>fromJson</code>, <code>toJson</code> y <code>copyWith</code>.</> },
            { titulo: 'Paso 2 · Leer', texto: <><code>ApiException</code>, <code>listar</code> y <code>obtener</code> con GET.</> },
            { titulo: 'Paso 3 · Crear', texto: <><code>crear</code> con POST (201).</> },
            { titulo: 'Paso 4 · Actualizar y eliminar', texto: <><code>alternar</code> con PUT y <code>eliminar</code> con DELETE.</> },
            { titulo: 'Paso 5 · El flujo', texto: <><code>main</code> que usa todo y maneja el 404.</> },
          ]} />
        </>
      ),
      actividades: [
        {
          id: 'k1', tipo: 'personalizada', puntos: 20, titulo: 'Paso 1: el modelo Tarea', etiquetaTipo: 'Caso práctico',
          enunciado: <><p>Completa la clase <code>Tarea</code> (campos <code>id</code>, <code>usuarioId</code>, <code>titulo</code>, <code>completada</code>):</p><ul><li><code>factory Tarea.fromJson</code> con <code>switch</code> y patrón de mapa sobre las claves JSON <code>id</code>, <code>userId</code>, <code>title</code>, <code>completed</code>; si no coincide, <code>throw const FormatException('JSON de tarea inválido')</code>.</li><li><code>toJson()</code> con esas mismas cuatro claves.</li><li><code>Tarea copyWith({'{'}bool? completada{'}'})</code>: copia con <code>completada</code> cambiada (o igual si es null).</li></ul></>,
          ...caso(K1_MODELO),
          pistas: ['Es el mismo fromJson del reto de Modelos.', <><code>copyWith</code>: <code>Tarea(id: id, usuarioId: usuarioId, titulo: titulo, completada: completada ?? this.completada)</code>.</>],
          explicacion: <p>El modelo inmutable traduce entre el JSON del servidor (claves en inglés) y los nombres de tu app, y <code>copyWith</code> prepara cambios sin modificar el original.</p>,
        },
        {
          id: 'k2', tipo: 'personalizada', puntos: 25, titulo: 'Paso 2: leer con GET', etiquetaTipo: 'Caso práctico',
          enunciado: <><ul><li><code>class ApiException implements Exception</code> con <code>final int statusCode</code>, <code>final String mensaje</code>, constructor <code>const ApiException(this.statusCode, this.mensaje)</code> y <code>toString()</code> que devuelve <code>Error 404: Tarea no encontrada</code>.</li><li><code>class TareasApi</code> con <code>static const _base = 'https://jsonplaceholder.typicode.com/todos'</code> y:<ul><li><code>Future&lt;List&lt;Tarea&gt;&gt; listar(int usuarioId)</code>: GET <code>$_base?userId=$usuarioId</code>; si no es 200, <code>ApiException(código, 'No se pudieron cargar las tareas')</code>.</li><li><code>Future&lt;Tarea&gt; obtener(int id)</code>: GET <code>$_base/$id</code>; si no es 200, <code>ApiException(código, 'Tarea no encontrada')</code>.</li></ul></li></ul></>,
          ...caso(K2_LEER),
          pistas: [<><code>toString()</code>: <code>'Error $statusCode: $mensaje'</code> con <code>@override</code>.</>, <>En <code>listar</code>: <code>(jsonDecode(response.body) as List&lt;dynamic&gt;).map((e) =&gt; Tarea.fromJson(e as Map&lt;String, dynamic&gt;)).toList()</code>.</>],
          explicacion: <p>Una clase de servicio concentra las URL y la conversión: los widgets solo llaman a <code>listar</code> u <code>obtener</code>. La excepción propia conserva el código de estado.</p>,
        },
        {
          id: 'k3', tipo: 'personalizada', puntos: 25, titulo: 'Paso 3: crear con POST', etiquetaTipo: 'Caso práctico',
          enunciado: <p>Agrega a <code>TareasApi</code> <code>Future&lt;Tarea&gt; crear(int usuarioId, String titulo)</code>: POST a <code>_base</code> con <code>headers: _cabeceras</code> (define <code>static const _cabeceras = &lt;String, String&gt;{'{'}'Content-Type': 'application/json; charset=UTF-8'{'}'}</code>) y el cuerpo <code>{'{'}'userId': usuarioId, 'title': titulo, 'completed': false{'}'}</code>. Si no es 201, lanza <code>ApiException(código, 'No se pudo crear la tarea')</code>.</p>,
          ...caso(K3_CREAR),
          pistas: ['La plantilla ya trae _cabeceras; úsala en headers.', <><code>body: jsonEncode({'{'}'userId': usuarioId, 'title': titulo, 'completed': false{'}'})</code> y compara con 201.</>],
          explicacion: <p>Con persistencia, la tarea creada aparece en el siguiente <code>listar</code>: así funciona una app real después de un POST.</p>,
        },
        {
          id: 'k4', tipo: 'personalizada', puntos: 30, titulo: 'Paso 4: actualizar y eliminar', etiquetaTipo: 'Caso práctico',
          enunciado: <><ul><li><code>Future&lt;Tarea&gt; alternar(Tarea tarea)</code>: PUT a <code>$_base/${'{'}tarea.id{'}'}</code> con la tarea completa y <code>completed</code> invertido (usa <code>copyWith</code> y <code>toJson</code>). Si no es 200: <code>ApiException(código, 'No se pudo actualizar la tarea')</code>.</li><li><code>Future&lt;void&gt; eliminar(int id)</code>: DELETE a <code>$_base/$id</code>. Si no es 200: <code>ApiException(código, 'No se pudo eliminar la tarea')</code>.</li></ul></>,
          ...caso(K4_ACTUALIZAR),
          pistas: [<><code>final cambiada = tarea.copyWith(completada: !tarea.completada);</code> y <code>body: jsonEncode(cambiada.toJson())</code>.</>, 'eliminar no devuelve nada: solo revisa el código y lanza si no es 200.'],
          explicacion: <p>PUT envía el recurso completo (por eso <code>copyWith</code> + <code>toJson</code>) y DELETE solo necesita el id. Tras borrar, consultar la tarea da 404.</p>,
        },
        {
          id: 'k5', tipo: 'personalizada', puntos: 30, titulo: 'Paso 5: el flujo completo', etiquetaTipo: 'Caso práctico',
          enunciado: <><p>Escribe <code>main</code> siguiendo los comentarios de la plantilla. La salida debe ser exactamente:</p><Codigo lenguaje="text" titulo="salida esperada" codigo={SALIDA_CASO.join('\n')} /></>,
          ...caso(K5_FLUJO),
          pistas: [<>Usa <code>await</code> en cada llamada y <code>resumen(tareas)</code> para la primera y la última línea. La tarea 32 se toma con <code>tareas.firstWhere((t) =&gt; t.id == 32)</code>.</>, <>El paso 5 es <code>try {'{'} await api.obtener(35); {'}'} on ApiException catch (e) {'{'} print('No se pudo consultar #35 -&gt; $e'); {'}'}</code>.</>],
          explicacion: <p>¡Completaste el CRUD! En Flutter, <code>listar</code> iría en <code>initState</code> con un <code>FutureBuilder</code>, y crear, alternar y eliminar se llamarían desde botones con <code>setState</code>, igual que en las recetas.</p>,
        },
      ],
    },

    /* =================== CIERRE =================== */
    {
      id: 'cierre', tipo: 'cierre', etiqueta: 'Cierre', titulo: 'Cierre y resultados',
      resumen: [
        <>Una petición tiene método, URL (<code>Uri</code>), cabeceras y cuerpo; la respuesta, un código de estado, cabeceras y cuerpo.</>,
        <>Todo es asíncrono: <code>Future</code>, <code>async</code> y <code>await</code>. Sin <code>await</code> tienes el Future, no el valor.</>,
        <>GET es la base: <code>await http.get</code> → revisar <code>statusCode</code> → <code>jsonDecode</code> → <code>fromJson</code>, o lanzar.</>,
        <>POST y PUT llevan <code>Content-Type: application/json</code> y <code>jsonEncode</code>; POST espera <code>201</code>, PUT y DELETE <code>200</code>.</>,
        <>Nunca devuelvas <code>null</code> ante un error: lanza y deja que <code>FutureBuilder</code> muestre <code>hasError</code>.</>,
        <>Llama a la petición en <code>initState</code>, no en <code>build</code>, y maneja <code>ClientException</code>, <code>FormatException</code> y <code>TimeoutException</code>.</>,
      ],
      contenido: (
        <>
          <Tabla encabezados={['', 'GET', 'POST', 'PUT', 'DELETE']} filas={[
            ['Función', <code>http.get</code>, <code>http.post</code>, <code>http.put</code>, <code>http.delete</code>],
            ['Ruta', <code>/albums/1</code>, <code>/albums</code>, <code>/albums/1</code>, <code>/albums/$id</code>],
            ['Cuerpo', '—', 'jsonEncode', 'jsonEncode', '—'],
            ['Éxito', '200', '201', '200', <>200 con <code>{'{}'}</code></>],
            ['Devuelve', <code>Album</code>, 'Album creado', 'Album actualizado', <code>Album.empty()</code>],
          ]} />
          <Callout variante="tip" titulo="Siguiente paso">
            Crea un proyecto con <code>flutter create konrad_pendientes</code>, agrega <code>http</code>, copia tu <code>TareasApi</code> a <code>lib/services</code> y
            muestra <code>listar(7)</code> con un <code>FutureBuilder</code>. Recuerda el permiso <code>INTERNET</code> en Android.
          </Callout>
        </>
      ),
      referencias: [
        { texto: 'Google. (s. f.). Fetch data from the internet. Flutter.', url: 'https://docs.flutter.dev/cookbook/networking/fetch-data' },
        { texto: 'Google. (s. f.). Send data to the internet. Flutter.', url: 'https://docs.flutter.dev/cookbook/networking/send-data' },
        { texto: 'Google. (s. f.). Update data over the internet. Flutter.', url: 'https://docs.flutter.dev/cookbook/networking/update-data' },
        { texto: 'Google. (s. f.). Delete data on the internet. Flutter.', url: 'https://docs.flutter.dev/cookbook/networking/delete-data' },
        { texto: 'Google. (s. f.). Asynchronous programming: futures, async, await. Dart.', url: 'https://dart.dev/libraries/async/async-await' },
        { texto: 'Google. (s. f.). Patterns. Dart.', url: 'https://dart.dev/language/patterns' },
        { texto: 'Google. (s. f.). FutureBuilder class. Flutter API.', url: 'https://api.flutter.dev/flutter/widgets/FutureBuilder-class.html' },
        { texto: 'Dart Team. (s. f.). http (versión 1.6.0) [Paquete de software]. pub.dev.', url: 'https://pub.dev/packages/http' },
        { texto: 'Typicode. (s. f.). JSONPlaceholder.', url: 'https://jsonplaceholder.typicode.com/' },
      ],
    },
  ],
})

