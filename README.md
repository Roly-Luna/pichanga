# PICHANGA

Aplicación web mobile-first para organizar un torneo de fútbol 7 con tres equipos, seis partidos de liga (ida y vuelta) y una gran final.

## Funciones
- Vista pública sin iniciar sesión: equipos y escudos, calendario de siete partidos, resultados y tabla de clasificación.
- Panel privado para actualizar los tres equipos, subir sus escudos y registrar los resultados.
- Los dos primeros de la fase de liga clasifican a la final.
- Sábado 12 de diciembre de 2026, de 7:00 PM a 9:00 PM aprox., en Cancha La 10 (Principal), Pablo Neruda 157, Surquillo 15038, **campo C2** (https://maps.app.goo.gl/VWAYr5X8nZHj7ScC8). Llegar puntuales.
- Cada partido dura 15 minutos con 1 minuto de descanso entre partidos; tras el partido 6 hay 2 minutos de descanso y la gran final dura 15 minutos.
- Control de horario para el administrador: «Empieza ahora» ajusta todo el horario si un partido arranca tarde; también ±1 min, +5 min y «A tiempo».
- La final empatada se define por penales. En la tabla, el desempate es: diferencia de goles, goles a favor y enfrentamiento directo.
- Aviso de «¡GOL!» en pantalla para el público cuando sube el marcador del partido en vivo.
- Botón «Compartir torneo» (WhatsApp o menú de compartir del teléfono).
- Botón «Reiniciar resultados»: deja todos los partidos 0 – 0 y abiertos (útil para limpiar pruebas antes del torneo).
- Modo prueba solo en local: `?inicio=14:15&duracion=2` mueve el torneo a hoy con partidos cortos.
- Panel «En vivo»: muestra en tiempo real el partido en juego (minuto, tiempo restante y marcador), el descanso y qué equipos juegan después. El marcador se actualiza en vivo si el administrador lo guarda durante el partido.
- Para probar el panel antes del torneo, abre la página con `?hora=19:20` (simula esa hora del día del torneo).
- Actualización en vivo entre dispositivos mediante Supabase Realtime.
- No se registran jugadores ni goleadores.

## Calendario
La fase de liga tiene seis partidos: todos contra todos, ida y vuelta. El orden es rotativo para repartir el descanso: nadie juega tres partidos seguidos y cada equipo descansa exactamente dos partidos, uno cada tres.
1. 7:00 – 7:15 PM · Equipo A vs. Equipo B (ida) · descansa C
2. 7:16 – 7:31 PM · Equipo B vs. Equipo C (ida) · descansa A
3. 7:32 – 7:47 PM · Equipo C vs. Equipo A (ida) · descansa B
4. 7:48 – 8:03 PM · Equipo B vs. Equipo A (vuelta) · descansa C
5. 8:04 – 8:19 PM · Equipo C vs. Equipo B (vuelta) · descansa A
6. 8:20 – 8:35 PM · Equipo A vs. Equipo C (vuelta) · descansa B

Descanso de 2 minutos y gran final de 8:37 a 8:52 PM.

El séptimo partido es la gran final entre los dos primeros de la tabla. La final no modifica la clasificación de la fase de liga.

## Clasificación
- Victoria: 3 puntos.
- Empate: 1 punto.
- Derrota: 0 puntos.
- Desempate: diferencia de goles, goles a favor y enfrentamiento directo (suma de ida y vuelta).
- Final empatada: penales.

## Tecnologías
HTML, CSS, JavaScript y Supabase (Database, Auth y Realtime).

## Configuración
1. Crea un proyecto en https://supabase.com/.
2. Ejecuta `supabase/schema.sql` en SQL Editor.
3. En Authentication, crea el usuario administrador configurado en `config.js`.
4. En Database / Replication, habilita Realtime para `public.tournament_state`.
5. Configura en `config.js` el Project URL y la publishable/anon key. No coloques una `service_role` key en el navegador.
6. En Netlify, conecta el repositorio `Roly-Luna/pichanga`. Deja el Build command vacío y utiliza `.` como Publish directory.

## Acceso
El público puede consultar el torneo sin iniciar sesión. La administración requiere la cuenta configurada en Supabase Auth. Las políticas RLS de la tabla controlan los permisos de escritura.

## Publicación en Netlify
- Repositorio: `Roly-Luna/pichanga`
- Build command: vacío
- Publish directory: `.`
- Archivo de entrada: `index.html`
- No requiere proceso de compilación.
