import Catalog from "./lib/Catalog";
import AMEStartApp from "./lib/nodes/AMEStartApp";
import AEStartApp from "./lib/nodes/AEStartApp";
import PremiereStartApp from "./lib/nodes/PremiereStartApp";
import AEShutdown from "./lib/nodes/AEShutdown";
import PremiereShutdown from "./lib/nodes/PremiereShutdown";
import AMEShutdown from "./lib/nodes/AMEShutdown";
import JobAMERender from "./lib/nodes/JobAMERender";

export default new Catalog(
    "Local Adobe Apps Control",
    "Node to control local Adobe Applications like After Effects, Premiere Pro and Media Encoder.",
    "https://app.helmut.cloud/img/logo_white.webp",
    "1.6.0",
    AMEStartApp,
    AEStartApp,
    PremiereStartApp,
    AEShutdown,
    PremiereShutdown,
    AMEShutdown,
    JobAMERender
);
