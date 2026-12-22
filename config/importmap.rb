# Pin npm packages by running ./bin/importmap

pin "application"
pin "stimulus" # @3.2.2
pin_all_from "app/javascript/controllers", under: "controllers"
