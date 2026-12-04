<?php
/**
 * Legacy temp-mail config. The live app reads TESTMAIL_APIKEY and TESTMAIL_NAMESPACE
 * from the server environment. Do not put key values in this file.
 */
return [
    'apikey'    => getenv('TESTMAIL_APIKEY') ?: '',
    'namespace' => getenv('TESTMAIL_NAMESPACE') ?: '',
];
