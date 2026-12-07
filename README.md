# PICHANGA

Aplicación web mobile-first para gestionar un torneo de fútbol 7 con 3 equipos, fase todos contra todos a doble vuelta (6 partidos) y final entre los dos primeros.

## Funciones
- Vista pública sin iniciar sesión: marcadores, calendario, clasificación, goleadores y plantillas.
- Panel de administración para editar equipos, jugadores, escudos, resultados y goleadores.
- Actualización en vivo entre dispositivos mediante Supabase Realtime.
- Diseño claro, responsive y accesible.

## Tecnologías
HTML, CSS, JavaScript y Supabase (Database, Auth y Realtime). No se necesita Tavily ni una API de IA.

## Configuración
1. Crea un proyecto en https://supabase.com/.
2. Ejecuta `supabase/schema.sql` en SQL Editor.
3. En Authentication, crea manualmente el usuario `pichanga.admin@pichanga.local` con una contraseña segura de al menos 8 caracteres. No uses la contraseña `123`: es demasiado débil y no cumple los requisitos mínimos recomendados.
4. En Database / Replication, habilita Realtime para `public.tournament_state`.
5. Copia `config.example.js` como `config.js` y coloca el Project URL y la anon/public key. La anon key está diseñada para estar en el navegador; nunca coloques la clave `service_role` aquí.
6. En Netlify, conecta el repositorio de GitHub `Roly-Luna/pichanga`. Usa estos ajustes: **Build command:** vacío, **Publish directory:** `.`. No requiere instalar dependencias ni ejecutar un build. Asegúrate de incluir `config.js` en el despliegue. La URL y la publishable key son públicas por diseño; nunca publiques una `service_role` key ni la contraseña del administrador.

## Acceso y seguridad
El público solo puede leer el estado del torneo. Las escrituras están restringidas mediante Row Level Security a la cuenta administradora de Supabase. El nombre de usuario que se escribe en la pantalla es `pichanga`; la autenticación se valida con Supabase Auth. No se guarda ninguna contraseña en el JavaScript del navegador.

## Formato
- Tres equipos, entre 7 y 8 jugadores cada uno.
- Seis partidos de liga: todos contra todos, ida y vuelta.
- Victoria 3 puntos, empate 1 y derrota 0.
- Desempate: diferencia de goles y goles a favor.
- Los dos primeros disputan la final.

## Heurísticas de Nielsen aplicadas
1. Visibilidad del estado: estado de conexión, partidos finalizados y hora de actualización.
2. Relación con el mundo real: vocabulario habitual de fútbol.
3. Control y libertad: navegación simple y cierre del panel.
4. Consistencia: botones, pestañas y tarjetas uniformes.
5. Prevención de errores: validación de formularios y confirmación de reinicio.
6. Reconocimiento: equipos, escudos y estados visibles.
7. Flexibilidad: acceso directo a secciones y panel administrativo.
8. Diseño minimalista: contenido priorizado y sin elementos innecesarios.
9. Recuperación de errores: mensajes de error y confirmaciones.
10. Ayuda: etiquetas claras, textos explicativos y esta guía.

## Publicación en Netlify
- Repositorio: `Roly-Luna/pichanga`
- Build command: dejar vacío
- Publish directory: `.`
- Archivo de entrada: `index.html`
- No hay proceso de compilación: es HTML, CSS y JavaScript estático.
- Cada push a `main` puede activar un nuevo deploy automático.

## Nota
Sin configurar Supabase, la interfaz funciona en modo local para revisar el diseño. Los cambios no se comparten entre dispositivos hasta configurar el proyecto Supabase. El torneo inicia vacío, sin equipos ficticios. Registra los equipos reales desde el panel para generar el calendario.
