// Configure your import map in config/importmap.rb. Read more: https://github.com/rails/importmap-rails
import { Application } from "stimulus"
import LabelResizerController from "controllers/label_resizer_controller"

const application = Application.start()
application.register("label-resizer", LabelResizerController)
