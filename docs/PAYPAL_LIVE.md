# PayPal Live · preparación del 18 de noviembre de 2026

## Revisión del pago único · 4 de diciembre de 2026

La consulta de solo lectura encontró dos intentos del día, ambos mensuales de 1 USD, con suscripción en `APPROVAL_PENDING` y sin orden de pago único. Esto identifica el tipo de operación creado; no confirma la causa del rechazo de PayPal ni acredita un pago realizado.

La página privada `/es/prueba-real` (y su versión inglesa) inicia ahora con donación única. El formulario y el resumen muestran explícitamente la frecuencia. La configuración pública conserva su frecuencia inicial anterior.

El servidor devuelve frecuencia, importe y moneda de la operación validada. El botón comprueba ese contrato y exige una orden para el pago único, con `intent=capture` y `vault=false`; una suscripción solo puede utilizarse en el flujo mensual. Las creaciones registran la referencia y el tipo de recurso en los logs, sin direcciones de correo, claves de acceso ni datos de tarjeta.

La comprobación definitiva del cobro, el recibo al donante y el aviso interno requiere un aporte real aprobado. Abrir el botón o crear una suscripción pendiente no valida la entrega de correos.

La publicación pública continúa con el enlace alojado de Wompi. Esta preparación no activa PayPal real al guardar una clave, desplegar una Preview o crear un plan.

## Separación

- Sandbox conserva `/api/paypal`, sus variables `PAYPAL_*` y su ledger actual.
- Live usa `/api/paypal/live`, `/api/paypal/live/events`, variables `PAYPAL_LIVE_*` exclusivas de Production y una base dedicada. La configuración rechaza una conexión al mismo ledger de Sandbox, incluso con otro usuario o el hostname pooled.
- La base Live lleva un marcador y un CHECK que solo admite `environment='production'`. El servicio verifica el marcador antes de acceder a sus registros.
- `PAYPAL_LIVE_CHECKOUT_STAGE` vacío mantiene la creación desactivada. `review` permite el hostname inmutable protegido del despliegue de Production y, desde la revisión del 30 de noviembre, una sesión temporal firmada en el dominio oficial. El visitante sin sesión y las Previews no obtienen acceso. `public` queda pendiente de autorización de lanzamiento. Conservar la protección de Vercel en los despliegues de revisión.
- Un donante existente conserva acceso autenticado al estado y cancelación aunque se deshabilite la creación de nuevos aportes. El receptor de eventos tampoco depende de habilitar nuevos cobros.

## Planes

`scripts/setup-paypal-live.mjs` es una orden de operador explícita, ajena al build. Usa una credencial temporal privada y la elimina al terminar, también si falla. Verifica OAuth y el permiso de suscripciones. Reutiliza un producto y los planes mensuales USD/EUR existentes antes de crear otros; guarda únicamente sus identificadores en el resultado.

Los planes base son de 1,00 en cada moneda, mensuales e indefinidos, sin cuota de inscripción ni cobro de saldo acumulado adicional. Son plantillas internas: la suscripción sobreescribe el precio con el total elegido por el donante. Antes de devolver al navegador el identificador aprobable, el servidor consulta y valida el contrato canónico: moneda, importe exacto, plan, frecuencia mensual, ausencia de cargos adicionales y relación con el aporte. Se comprueba de nuevo al confirmar y al recibir eventos.

La preparación de planes no crea órdenes ni suscripciones de prueba en Live y no captura pagos.

La preparación utilizó un receptor temporal de operador en un despliegue staged con Vercel Authentication, token de 256 bits, origen coincidente y hostname inmutable de Production. Permitió únicamente planes, esquema, webhook y las dos pruebas de correo autorizadas, con recursos y destinos fijos; nunca devolvió credenciales. Tras comprobar los servicios se retiró el receptor del código y se eliminó la copia local del token. La variable auxiliar de Vercel quedó sin uso: su eliminación exige confirmación adicional del CLI y se optó por conservarla sin ampliar permisos. Las copias antiguas del receptor tienen además una caducidad fija el 19 de noviembre de 2026 a las 22:30 UTC.

La base Live usa un proyecto independiente de Neon Free, sin copiar registros ni contraseñas de Sandbox. La migración exige un hostname diferente al de Sandbox, conexión directa y una base vacía o con el marcador Live correcto. Usa el SQL versionado y revierte las filas ficticias de verificación. La integración de Vercel se conecta solo a Production con prefijo `PAYPAL_LIVE`.

## Notificaciones y correos

El webhook Live se registra en `https://fundacionalmaarcoiris.org/api/paypal/live/events`. Solo verifica eventos mediante PayPal Live y su propio webhook ID. El payload y el retorno del navegador no son prueba de pago: se vuelve a consultar el recurso canónico y se deduplican eventos y transacciones. Una suscripción ACTIVE no equivale a un pago COMPLETED.

Los correos requieren una activación independiente, remitente verificado y fecha de inicio. `PAYPAL_LIVE_EMAILS_ENABLED=review` envía ambos modelos únicamente a `webmaster@fundacionalmaarcoiris.org`. `public` permite enviar al correo del pagador confirmado por PayPal y a `misiones@fundacionalmaarcoiris.org`. No se reutiliza la clave de correo de Sandbox automáticamente.

El aviso se guarda en la base antes de programar un Workflow duradero. Sus reintentos vuelven a verificar el pago y usan claves de idempotencia de Resend; no guardan secretos ni el correo del donante en argumentos del Workflow. Los reintentos quedan dentro de 23 horas y después requieren conciliación manual. Los mensajes en español e inglés enlazan al formulario SARLAFT y distinguen pago y registro; no prometen certificados automáticos.

## Validación pendiente de servicios

El código y las pruebas automatizadas no acreditan que los planes, webhook, base Live o correo estén conectados. Registrar evidencia de cada conexión. Antes de publicar: comprobar USD y EUR, pago único y mensual, importe elegido, aprobación y rechazo, eventos repetidos, página de gracias y registro, cancelación y correos. El pago de validación Live debe autorizarlo personalmente el titular del medio de pago; nunca se presentan tarjetas Sandbox como válidas para Live.

## Conexiones verificadas · 18 de noviembre de 2026

- API Live autenticada y permiso de suscripciones confirmado. Producto `PROD-13J08517NH669333G`; planes canónicos mensuales `P-7RG48290YW7276707NL7C2QQ` (USD) y `P-5HD16607KF7031356NL7C2QY` (EUR). Identificadores guardados solo en Production.
- Neon Free: recurso `alma-arcoiris-paypal-live`, proyecto independiente `sweet-mud-91428611`, rama `br-young-recipe-bb86o4uq`. Enlace de Vercel solo a Production con prefijo propio. Migración realizada; marcador Production y restricción comprobados; filas ficticias revertidas. No se copió la base Sandbox.
- Receptor publicado en el dominio con checkout Live desactivado. Un POST sin firma devuelve HTTP 401. Webhook Live `7E535728141573414` creado y consultado en PayPal para los 16 tipos de eventos definidos. Su ID está guardado y cargado en Production.
- Clave Resend «Alma Arcoíris PayPal Live» creada con autorización, permiso de envío y dominio fundacionalmaarcoiris.org; guardada como secreto exclusivamente de Production. Modo de correo `review`: ambos destinatarios se redirigen únicamente a webmaster@fundacionalmaarcoiris.org. Remitente webmaster y respuesta a contacto de la fundación.
- Dos mensajes de conexión claramente identificados como pruebas, en español e inglés, aceptados por Resend y mostrados como `delivered`. IDs `01a1f162-0997-7c76-988a-fc7e947d509f` y `01a1f162-09cf-754b-a839-7946ee76d2cb`. No contienen una donación ficticia ni se enviaron a donantes. Esto comprueba la entrega de correo, no el proceso completo de una donación.
- No se han creado órdenes ni suscripciones de donantes ni capturado pagos. El botón público mantiene el enlace alojado de Wompi.

El 18 de noviembre quedó pendiente el Merchant ID de la cuenta receptora porque la pantalla de información comercial aparecía en blanco. Ese dato se completó en la revisión del 30 de noviembre descrita a continuación.

## Revisión de configuración · 30 de noviembre de 2026

- Las credenciales Live ya estaban guardadas. No se solicitaron ni crearon claves nuevas. Se conservaron los planes USD/EUR, el webhook, la base y la configuración de correo existentes.
- Se recuperó el identificador de la cuenta receptora desde el perfil público que el usuario ya había proporcionado: `https://paypal.me/AlmaArcoirisOrg`. El perfil muestra «Fundación Alma Arcoíris Colombia» y el campo `payerId` de su propietario. Se guardó como `PAYPAL_LIVE_MERCHANT_ID` exclusivamente en Production; el identificador genérico anterior corresponde a Sandbox y permanece separado.
- Se creó una revisión protegida con Vercel Authentication, a partir del mismo commit público `48ef012d5b2a61b0a552d0d7b9109c7b437da93a`, sin asignarle los dominios públicos: `https://fundacion-alma-arcoiris-on1kfnxzu-jorges-projects-fa9fcc5f.vercel.app`. `PAYPAL_LIVE_CHECKOUT_STAGE=review` se aplicó únicamente a ese despliegue, sin habilitarlo como variable general del proyecto.
- En la revisión, `GET /api/paypal/live` devuelve `configured=true` y `environment=production`: acredita que la configuración está completa y que la base responde con el marcador Live correcto. Esta ruta no verifica por sí misma OAuth, planes ni la recepción de un pago.
- PayPal entregó su JavaScript SDK real mediante HTTP 200. No se crearon órdenes ni suscripciones ni se realizaron cobros durante esta comprobación.
- Los correos siguen en modo `review`, dirigidos exclusivamente a `webmaster@fundacionalmaarcoiris.org`. El dominio público conserva el despliegue anterior y devuelve `configured=false` en la API Live.

Pendientes antes del lanzamiento público: validar un pago autorizado, su cuenta receptora, importe y moneda, evento firmado, registro, página de gracias, correo del comprobante y cancelación. La configuración completa, la creación del webhook, la respuesta 401 y las pruebas de correo no equivalen a haber verificado un pago real. El checkout Live público sigue desactivado.

## Prueba real en el dominio oficial

El usuario solicitó realizar el recorrido completo en el dominio oficial con su tarjeta y su propio correo, incluyendo una suscripción mensual y su cancelación. La ruta `/{lang}/prueba-real` no se incorpora al menú ni al sitemap y lleva `noindex` y `no-referrer`.

- El enlace de invitación lleva una clave aleatoria exclusiva de revisión en el fragmento; no se guarda en Git ni se envía como parte de la URL HTTP. Al pulsar «Abrir prueba real», un POST de mismo origen comprueba la clave y su vencimiento y crea una cookie firmada, HttpOnly, Secure y SameSite=Lax. Después se retira el fragmento.
- `PAYPAL_LIVE_REVIEW_TOKEN` y `PAYPAL_LIVE_REVIEW_EXPIRES_AT` configuran la invitación. Desde la ampliación solicitada el 9 de diciembre, la cookie dura hasta 30 días y nunca sobrepasa el vencimiento absoluto de la invitación, que el servidor también comprueba. Rotar la clave revoca las sesiones anteriores.
- `PAYPAL_LIVE_CHECKOUT_STAGE=review` conserva Wompi para el visitante público. Solo una sesión de revisión válida puede crear aportes Live en el dominio oficial. El API vuelve a verificar el acceso; no basta con modificar la interfaz.
- Antes de abrir esa sesión, el servidor comprueba OAuth, ambos planes canónicos mensuales USD/EUR sin cargos adicionales, el webhook registrado y el marcador de la base Live. Son comprobaciones de lectura: no crean ni capturan pagos.
- Para la prueba completa solicitada, `PAYPAL_LIVE_EMAILS_ENABLED=public` envía al correo del pagador confirmado por PayPal y a `misiones@fundacionalmaarcoiris.org`. Esta opción de correo no activa el checkout público. La fecha de inicio de correo excluye los pagos anteriores a la habilitación.
- El contenedor de medición no se carga en la página de acceso ni durante la sesión de revisión. La invitación no se incorpora a eventos de medición.
- Después del pago confirmado se muestra el registro SARLAFT y el enlace personal de gestión. Hay que guardar ese enlace para consultar o cancelar el aporte mensual; el acceso autenticado de un aporte existente sigue disponible cuando venza la invitación de revisión.

La validación con una tarjeta real la realiza su titular. Revisar pago único y mensual, USD/EUR, español/inglés, recepción del correo, estado de la suscripción y cancelación confirmada por PayPal. Registrar estos resultados por separado de las comprobaciones de configuración.

El 9 de diciembre el usuario solicitó más tiempo para que la clienta pueda probar sin hacerlo al recibir el enlace. Se conserva la clave de la invitación compartida y se amplía únicamente su fecha absoluta a 30 días desde la renovación. La sesión también admite hasta 30 días, limitada siempre por esa fecha. El acceso continúa siendo privado por enlace y no habilita PayPal para el visitante sin sesión. La ampliación no crea suscripciones ni modifica o cancela las existentes.

### Correo de cancelación mensual — 4 de diciembre de 2026

La cancelación confirmada por la API de PayPal genera un aviso al correo del suscriptor y otro a `misiones@fundacionalmaarcoiris.org`, con el logo oficial y el idioma del aporte. El mismo recorrido cubre las cancelaciones desde el enlace personal, las detectadas al consultar el estado y las notificadas por el webhook firmado de PayPal.

Solo se admite `CANCELLED` para una suscripción mensual cuyo titular, plan, importe y moneda coincidan con el aporte guardado. El envío vuelve a comprobar el estado cancelado de esa suscripción en la base correspondiente. Se reutilizan la cola y los reintentos existentes: la clave única por suscripción/cancelación y las claves de Resend por destinatario evitan duplicar avisos. No se crea una migración ni se alteran las credenciales o la habilitación del checkout público.

El correo comunica la cancelación de futuros aportes y la posibilidad de que termine un cobro que ya esté en proceso. No anuncia un nuevo pago, una devolución ni un registro SARLAFT completado. Las pruebas automatizadas usan recursos y correos ficticios, sin enviar mensajes reales. La recepción efectiva por el donante y la fundación debe comprobarse cuando la titular autorice y cancele la suscripción de validación Live.
